"""Offline tests: the Groq client is faked, so no API key or network is needed.

Run from backend/ with:  python -m unittest
"""
import inspect
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("GROQ_API_KEY", "test-key")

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

    def test_api_failure_is_reported(self):
        self.create.side_effect = RuntimeError("boom")
        self.assertEqual(code_analyzer.analyze("x", "python"), {"error": "boom"})


class EndpointTests(unittest.TestCase):
    def test_blocking_endpoints_run_in_threadpool(self):
        # The Groq client is synchronous. Inside `async def` it would freeze the
        # event loop, so one slow request would stall every other one.
        for endpoint in (
            main.analyze_endpoint, main.explain_endpoint, main.convert_endpoint
        ):
            self.assertFalse(inspect.iscoroutinefunction(endpoint), endpoint.__name__)


if __name__ == "__main__":
    unittest.main()
