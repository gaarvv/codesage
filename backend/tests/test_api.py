"""Offline tests: the Groq client is faked, so no API key or network is needed.

Run from backend/ with:  python -m unittest
"""
import inspect
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("GROQ_API_KEY", "test-key")

import httpx
from groq import RateLimitError
from pydantic import ValidationError

import main
from services import code_analyzer


def _reply(content, finish_reason="stop"):
    message = SimpleNamespace(content=content)
    return SimpleNamespace(
        choices=[SimpleNamespace(message=message, finish_reason=finish_reason)]
    )


class AnalyzerTests(unittest.TestCase):
    def setUp(self):
        patcher = patch.object(code_analyzer, "_client")
        self.create = patcher.start().chat.completions.create
        self.addCleanup(patcher.stop)

    def test_does_not_use_retired_model(self):
        self.create.return_value = _reply('{"summary": "ok"}')
        for call in (
            lambda: code_analyzer.analyze("x", "python"),
            lambda: code_analyzer.explain("x", "python"),
            lambda: code_analyzer.convert("x", "python", "go"),
        ):
            call()
            self.assertNotEqual(
                self.create.call_args.kwargs["model"], "llama-3.1-8b-instant"
            )

    def test_reads_plain_and_fenced_json(self):
        for raw in ('{"summary": "ok"}', '```json\n{"summary": "ok"}\n```'):
            self.create.return_value = _reply(raw)
            self.assertEqual(code_analyzer.analyze("x", "python"), {"summary": "ok"})

    def test_truncated_reply_gives_clear_error(self):
        self.create.return_value = _reply('{"summary": "o', "length")
        self.assertIn("too long", code_analyzer.analyze("x", "python")["error"])

    def test_non_object_json_is_an_error(self):
        for raw in ("[1, 2]", "null", None):
            self.create.return_value = _reply(raw)
            self.assertIn("error", code_analyzer.analyze("x", "python"))

    def test_api_failure_is_reported_without_details(self):
        self.create.side_effect = RuntimeError("organization org_123 failed")
        with self.assertLogs(code_analyzer.logger, "ERROR"):
            error = code_analyzer.analyze("x", "python")["error"]
        self.assertIn("could not answer", error)
        self.assertNotIn("org_123", error)

    def test_rate_limit_is_explained(self):
        response = httpx.Response(429, request=httpx.Request("POST", "http://test"))
        self.create.side_effect = RateLimitError("org_123", response=response, body=None)
        self.assertIn("busy", code_analyzer.analyze("x", "python")["error"])

    def test_mentor_sees_the_task_code_and_problem(self):
        self.create.return_value = _reply('{"first_gap": "filter", "hint": "Look at your WHERE."}')
        # Braces in the learner's code must not break the prompt.
        result = code_analyzer.mentor("MongoDB", "Find trains", "db.find({})", "No rows")
        self.assertEqual(result, {"hint": "Look at your WHERE."})
        system, user = self.create.call_args.kwargs["messages"]
        self.assertIn("Never tell them what to type", system["content"])
        for part in ("Find trains", "db.find({})", "No rows"):
            self.assertIn(part, user["content"])

    def test_mentor_rejects_oversized_input(self):
        with self.assertRaises(ValidationError):
            main.MentorRequest(language="SQL", task="x", code="y" * 6001)


class EndpointTests(unittest.TestCase):
    def test_blocking_endpoints_run_in_threadpool(self):
        # The Groq client is synchronous. Inside `async def` it would freeze the
        # event loop, so one slow request would stall every other one.
        for endpoint in (
            main.analyze_endpoint, main.explain_endpoint,
            main.convert_endpoint, main.mentor_endpoint,
        ):
            self.assertFalse(inspect.iscoroutinefunction(endpoint), endpoint.__name__)


if __name__ == "__main__":
    unittest.main()
