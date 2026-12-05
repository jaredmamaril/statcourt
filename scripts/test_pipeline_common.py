"""Run from the repo root: python -m unittest discover -s scripts -p "test_*.py" """

import unittest
from datetime import date

import contextlib
import io

from pipeline_common import current_nba_season, format_season, recent_seasons, trigger_vercel_deploy


class CurrentNbaSeasonTest(unittest.TestCase):
    def test_september_is_still_the_previous_season(self):
        self.assertEqual(current_nba_season(date(2026, 9, 30)), "2025-26")

    def test_october_starts_the_new_season(self):
        self.assertEqual(current_nba_season(date(2026, 10, 1)), "2026-27")
        self.assertEqual(current_nba_season(date(2026, 11, 24)), "2026-27")

    def test_calendar_year_boundary_stays_in_the_same_season(self):
        self.assertEqual(current_nba_season(date(2026, 12, 31)), "2026-27")
        self.assertEqual(current_nba_season(date(2027, 1, 1)), "2026-27")
        self.assertEqual(current_nba_season(date(2027, 6, 30)), "2026-27")

    def test_century_rollover_formatting(self):
        self.assertEqual(format_season(1999), "1999-00")
        self.assertEqual(current_nba_season(date(2099, 10, 15)), "2099-00")

    def test_recent_seasons_end_with_the_current_season(self):
        self.assertEqual(
            recent_seasons(3, date(2026, 11, 24)),
            ["2024-25", "2025-26", "2026-27"],
        )


if __name__ == "__main__":
    unittest.main()


HOOK = "https://api.vercel.com/v1/integrations/deploy/prj_test/secret"


class FakeResponse:
    def __init__(self, status):
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class TriggerVercelDeployTest(unittest.TestCase):
    def run_hook(self, env, opener=None):
        calls = []

        def default_opener(request, timeout):
            calls.append((request.full_url, request.get_method(), timeout))
            return FakeResponse(201)

        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            started = trigger_vercel_deploy(env=env, opener=opener or default_opener)

        return started, calls, output.getvalue()

    def test_posts_to_the_hook_without_printing_it(self):
        started, calls, output = self.run_hook({"VERCEL_DEPLOY_HOOK_URL": HOOK})

        self.assertTrue(started)
        self.assertEqual(calls, [(HOOK, "POST", 30)])
        self.assertNotIn("secret", output)

    def test_skips_without_a_hook(self):
        started, calls, output = self.run_hook({})

        self.assertFalse(started)
        self.assertEqual(calls, [])
        self.assertIn("VERCEL_DEPLOY_HOOK_URL is not set", output)

    def test_refuses_a_url_that_is_not_a_vercel_hook(self):
        started, calls, _ = self.run_hook({"VERCEL_DEPLOY_HOOK_URL": "https://example.com/hook"})

        self.assertFalse(started)
        self.assertEqual(calls, [])

    def test_reports_failures_without_the_url(self):
        def failing_opener(request, timeout):
            raise OSError(f"could not reach {request.full_url}")

        started, _, output = self.run_hook({"VERCEL_DEPLOY_HOOK_URL": HOOK}, failing_opener)

        self.assertFalse(started)
        self.assertIn("Could not start the Vercel deploy (OSError)", output)
        self.assertNotIn("secret", output)

    def test_reports_an_error_status(self):
        started, _, output = self.run_hook(
            {"VERCEL_DEPLOY_HOOK_URL": HOOK}, lambda request, timeout: FakeResponse(404)
        )

        self.assertFalse(started)
        self.assertIn("HTTP 404", output)
