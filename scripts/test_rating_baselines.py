"""Run from the repo root: python -m unittest discover -s scripts -p "test_*.py"

--baseline-file in import-career-legacy.py and import-star-power.py: only the change
the new career stats cause is written; any other gap between the stored value and
today's formula (drift) is kept. Network libraries are stubbed (CI doesn't install them).
"""

import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS = Path(__file__).parent


def stub_modules():
    curl = types.ModuleType("curl_cffi")
    curl.requests = types.SimpleNamespace(Session=lambda **_: types.SimpleNamespace(get=lambda *a, **k: None))
    http = types.ModuleType("nba_api.stats.library.http")
    http.NBAStatsHTTP = type("NBAStatsHTTP", (), {})
    endpoints = types.ModuleType("nba_api.stats.endpoints")
    endpoints.playerawards = types.SimpleNamespace()
    supabase = types.ModuleType("supabase")
    supabase.create_client = lambda *a, **k: None

    return {
        "curl_cffi": curl,
        "nba_api": types.ModuleType("nba_api"),
        "nba_api.stats": types.ModuleType("nba_api.stats"),
        "nba_api.stats.library": types.ModuleType("nba_api.stats.library"),
        "nba_api.stats.library.http": http,
        "nba_api.stats.endpoints": endpoints,
        "supabase": supabase,
    }


def load(name, file):
    with mock.patch.dict(sys.modules, stub_modules()):
        spec = importlib.util.spec_from_file_location(name, SCRIPTS / file)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)

    return module


legacy = load("import_career_legacy", "import-career-legacy.py")
star = load("import_star_power", "import-star-power.py")


class StatsCausedChangesTest(unittest.TestCase):
    def test_legacy_moves_the_stored_value_by_the_stats_change_only(self):
        # Stored 70 (a value today's formula wouldn't give) is kept as the base.
        self.assertEqual(legacy.stats_caused_legacy(70, new_score=24.5, baseline_score=22.5), 72.0)

    def test_legacy_without_a_stats_change_is_not_written(self):
        # Drift alone (stored 70, formula 22.4) writes nothing.
        self.assertIsNone(legacy.stats_caused_legacy(70, new_score=22.4, baseline_score=22.4))

    def test_legacy_stays_in_range(self):
        self.assertEqual(legacy.stats_caused_legacy(99.5, new_score=90, baseline_score=88), 100)

    def test_star_power_moves_the_stored_value_by_the_stats_change_only(self):
        self.assertEqual(star.stats_caused_star_power(84, new_score=55, baseline_score=53), 86)
        self.assertIsNone(star.stats_caused_star_power(84, new_score=53, baseline_score=53))

    def test_star_power_stays_in_range(self):
        self.assertEqual(star.stats_caused_star_power(26, new_score=40, baseline_score=45), 25)

    def test_star_power_reads_the_new_career_columns(self):
        player = {"ppg": 25, "apg": 6, "games": 900, "three_percent": None, "ft_percent": 80, "career_legacy": 90}
        baseline = {**player, "three_percent": 0}

        # Untracked threes (None) and the old stored 0 score the same.
        self.assertEqual(star.estimate_star_power(player), star.estimate_star_power(baseline))


if __name__ == "__main__":
    unittest.main()
