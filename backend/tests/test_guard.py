"""Offline tests for the limit and the bot check: Cloudflare and Groq are faked."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("GROQ_API_KEY", "test-key")

import httpx
from fastapi.testclient import TestClient

import main
from services import guard

ASK = {"language": "SQL", "task": "Find trains", "code": "SELECT 1"}
BODIES = {
    "/mentor": ASK,
    "/analyze": {"language": "SQL", "code": "SELECT 1"},
    "/explain": {"language": "SQL", "code": "SELECT 1"},
    "/convert": {"from_language": "SQL", "to_language": "Go", "code": "SELECT 1"},
}


class Clock:
    now = 1000.0

    def __call__(self):
        return self.now


class LimiterTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock()
        self.limiter = guard.Limiter(((2, 60), (3, 3600)), self.clock)

    def test_stops_a_burst_and_says_how_long_to_wait(self):
        self.assertEqual([self.limiter.ask("a") for _ in range(3)], [0, 0, 60])
        self.clock.now += 45.5
        self.assertEqual(self.limiter.ask("a"), 15)
        self.clock.now += 15
        self.assertEqual(self.limiter.ask("a"), 0)

    def test_stops_slow_but_endless_use(self):
        for _ in range(3):
            self.assertEqual(self.limiter.ask("a"), 0)
            self.clock.now += 100
        self.assertEqual(self.limiter.ask("a"), 3300)
        self.clock.now += 3300
        self.assertEqual(self.limiter.ask("a"), 0)

    def test_visitors_do_not_use_up_each_others_turns(self):
        for _ in range(3):
            self.limiter.ask("a")
        self.assertEqual(self.limiter.ask("b"), 0)

    def test_memory_does_not_grow_without_end(self):
        with patch.object(guard, "MOST_VISITORS", 100):
            for n in range(1000):
                self.limiter.ask(str(n))
            self.assertLessEqual(len(self.limiter._asked), 100)
        self.clock.now += 3601
        self.limiter.ask("late")
        self.assertEqual(list(self.limiter._asked), ["late"])


class VisitorTests(unittest.TestCase):
    def visitor(self, host="10.0.0.1", **headers):
        names = {name.replace("_", "-"): value for name, value in headers.items()}
        return guard.visitor(SimpleNamespace(headers=names, client=SimpleNamespace(host=host)))

    def test_trusts_cloudflare_and_not_what_a_visitor_can_fake(self):
        self.assertEqual(self.visitor(cf_connecting_ip="198.51.100.4", x_forwarded_for="203.0.113.7"), "198.51.100.4")
        self.assertEqual(self.visitor(x_forwarded_for="203.0.113.7"), "10.0.0.1")

    def test_says_so_when_render_stops_sending_addresses(self):
        with patch.dict(os.environ, {"RENDER": "true"}), self.assertLogs(guard.logger, "WARNING"):
            self.visitor()

    def test_one_ipv6_connection_is_one_visitor(self):
        home = [self.visitor(cf_connecting_ip=f"2001:db8:1:2::{n}") for n in (1, 2)]
        self.assertEqual(home[0], home[1])
        self.assertNotEqual(home[0], self.visitor(cf_connecting_ip="2001:db8:1:3::1"))


class EndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        for patcher in (
            patch.object(guard, "limiter", guard.Limiter()),
            patch.dict(os.environ),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        os.environ.pop("TURNSTILE_SECRET_KEY", None)
        self.groq = {}
        for name in ("mentor", "analyze", "explain", "convert"):
            patcher = patch.object(main, name, return_value={"hint": "ok"})
            self.groq["/" + name] = patcher.start()
            self.addCleanup(patcher.stop)

    def ask(self, path="/mentor", body=None, ip="198.51.100.4", token=None):
        headers = {"CF-Connecting-IP": ip, "Origin": "https://example.com"}
        if token:
            headers["X-Turnstile-Token"] = token
        return self.client.post(path, json=body or BODIES[path], headers=headers)

    def cloudflare(self, answer=None, **kwargs):
        os.environ["TURNSTILE_SECRET_KEY"] = "secret"
        patcher = patch.object(guard.httpx, "post", return_value=httpx.Response(200, json=answer), **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def test_the_limit_covers_every_ai_endpoint_together(self):
        most = guard.LIMITS[0][0]
        paths = [list(BODIES)[n % len(BODIES)] for n in range(most)]
        self.assertEqual({self.ask(path).status_code for path in paths}, {200})
        for path in BODIES:
            self.assertEqual(self.ask(path).status_code, 429, path)
        self.assertEqual(sum(fake.call_count for fake in self.groq.values()), most)
        self.assertEqual(self.ask(ip="198.51.100.5").status_code, 200)

    def test_the_site_can_read_how_long_to_wait(self):
        for _ in range(guard.LIMITS[0][0]):
            self.ask()
        response = self.ask()
        self.assertIn(int(response.headers["Retry-After"]), range(1, 61))
        self.assertIn("Retry-After", response.headers["Access-Control-Expose-Headers"])
        self.assertIn("Access-Control-Allow-Origin", response.headers)

    def test_the_front_page_is_never_limited(self):
        self.assertEqual({self.client.get("/").status_code for _ in range(20)}, {200})

    def test_works_without_cloudflare(self):
        self.assertEqual(self.ask().status_code, 200)

    def test_lets_a_person_through(self):
        post = self.cloudflare({"success": True})
        self.assertEqual(self.ask(token="good").status_code, 200)
        self.assertEqual(post.call_args.kwargs["data"], {"secret": "secret", "response": "good"})

    def test_refuses_a_bot_before_it_reaches_the_ai(self):
        post = self.cloudflare({"success": False, "error-codes": ["invalid-input-response"]})
        for path in BODIES:
            self.assertEqual(self.ask(path, token="bad").status_code, 403, path)
            self.groq[path].assert_not_called()
        post.reset_mock()
        for token in (None, "x" * 5000):
            self.assertEqual(self.ask(ip="198.51.100.6", token=token).status_code, 403)
        post.assert_not_called()

    def test_sage_still_answers_when_cloudflare_is_down(self):
        self.cloudflare(side_effect=httpx.ConnectTimeout("slow"))
        with self.assertLogs(guard.logger, "WARNING"):
            self.assertEqual(self.ask(token="good").status_code, 200)
        self.cloudflare({"success": False, "error-codes": ["internal-error"]})
        with self.assertLogs(guard.logger, "WARNING"):
            self.assertEqual(self.ask(token="good").status_code, 200)

    def test_a_wrong_secret_is_logged_without_showing_it(self):
        self.cloudflare({"success": False, "error-codes": ["invalid-input-secret"]})
        os.environ["TURNSTILE_SECRET_KEY"] = "0xPRIVATE"
        with self.assertLogs(guard.logger, "ERROR") as logs:
            self.assertEqual(self.ask(token="good").status_code, 403)
        self.assertNotIn("0xPRIVATE", "".join(logs.output))

    def test_refuses_huge_pieces_of_code(self):
        for path in BODIES:
            response = self.ask(path, {**BODIES[path], "code": "x" * (main.MOST_CODE + 1)})
            self.assertEqual(response.status_code, 422, path)
            self.groq[path].assert_not_called()


if __name__ == "__main__":
    unittest.main()
