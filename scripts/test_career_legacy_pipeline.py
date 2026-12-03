"""Run from the repo root: python -m unittest discover -s scripts -p "test_*.py"
(or python -m pytest scripts).

Issue #43: players.career_legacy defaulted to 70 and the roster importer didn't write
it, so new rookies got 70 and a star power from another formula. These check that a
new player is written with the computed ratings, and the backfill for the rows already
stored. nba_api, curl_cffi and supabase are stubbed (CI doesn't install them), and
Supabase is an in-memory stand-in.
"""

import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS = Path(__file__).parent
sys.path.insert(0, str(SCRIPTS))


def stub_modules():
    class Session:
        def get(self, *_args, **_kwargs):
            return None

    def module(name, **attributes):
        stub = types.ModuleType(name)
        stub.__dict__.update(attributes)
        return stub

    endpoints = module(
        "nba_api.stats.endpoints",
        playercareerstats=types.SimpleNamespace(PlayerCareerStats=None),
        commonplayerinfo=types.SimpleNamespace(),
        leaguedashplayerstats=types.SimpleNamespace(),
    )

    return {
        "supabase": module("supabase", create_client=None),
        "curl_cffi": module("curl_cffi"),
        "curl_cffi.requests": module("curl_cffi.requests", Session=lambda **_kwargs: Session()),
        "nba_api": module("nba_api"),
        "nba_api.stats": module("nba_api.stats"),
        "nba_api.stats.library": module("nba_api.stats.library"),
        "nba_api.stats.library.http": module("nba_api.stats.library.http", NBAStatsHTTP=type("NBAStatsHTTP", (), {})),
        "nba_api.stats.static": module("nba_api.stats.static", players=types.SimpleNamespace()),
        "nba_api.stats.endpoints": endpoints,
    }


def load_script(module_name, file_name):
    with mock.patch.dict(sys.modules, stub_modules()):
        spec = importlib.util.spec_from_file_location(module_name, SCRIPTS / file_name)
        script = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(script)

    return script


import player_rating_formulas as formulas  # noqa: E402

roster_importer = load_script("import_missing_roster_players", "import-missing-roster-players.py")
backfill = load_script("backfill_career_legacy", "backfill-career-legacy.py")
career_legacy_script = formulas.career_legacy_script
star_power_script = formulas.star_power_script

LEGACY_COLUMN_DEFAULT = 70  # the old players.career_legacy default


class FakeQuery:
    def __init__(self, db, table):
        self.db, self.table, self.action, self.payload, self.filters = db, table, "select", None, []

    def select(self, _columns):
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.window = (start, end)
        return self

    def eq(self, column, value):
        self.filters.append(lambda row: row.get(column) == value)
        return self

    def is_(self, column, value):
        assert value == "null"
        self.filters.append(lambda row: row.get(column) is None)
        return self

    @property
    def not_(self):
        query = self

        class Not:
            def is_(self, column, _value):
                query.filters.append(lambda row: row.get(column) is not None)
                return query

        return Not()

    def upsert(self, payload, on_conflict):
        self.action, self.payload, self.key = "upsert", payload, on_conflict
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def execute(self):
        rows = self.db.tables.setdefault(self.table, [])
        matched = [row for row in rows if all(test(row) for test in self.filters)]

        if self.action == "upsert":
            existing = [row for row in rows if row.get(self.key) == self.payload[self.key]]
            if existing:
                existing[0].update(self.payload)
            else:
                # Like the old column default: a payload without career_legacy got 70.
                rows.append({"career_legacy": self.db.legacy_default, **self.payload})
            return types.SimpleNamespace(data=[self.payload])

        if self.action == "update":
            for row in matched:
                row.update(self.payload)
            return types.SimpleNamespace(data=matched)

        start, end = getattr(self, "window", (0, len(matched)))
        return types.SimpleNamespace(data=matched[start : end + 1])


class FakeSupabase:
    def __init__(self, tables, legacy_default=LEGACY_COLUMN_DEFAULT):
        self.tables, self.legacy_default = tables, legacy_default

    def table(self, name):
        return FakeQuery(self, name)


class FakeTotals:
    """The one-row career totals frame nba_api returns."""

    empty = False

    def __init__(self, row):
        self.iloc = [row]


ROOKIE_TOTALS = {"GP": 18, "PTS": 270, "REB": 99, "AST": 36, "STL": 18, "BLK": 9, "FG_PCT": 0.462, "FG3_PCT": 0.341, "FT_PCT": 0.781}
ROOKIE_INFO = {
    "team": "BOS",
    "apiPosition": "Forward",
    "jersey": 7,
    "heightInches": 81,
    "weightPounds": 225,
    "fromYear": 2026,
    "toYear": 2026,
}


def run_roster_import(db, totals=ROOKIE_TOTALS):
    career = types.SimpleNamespace(
        career_totals_regular_season=types.SimpleNamespace(get_data_frame=lambda: FakeTotals(totals))
    )
    helpers = roster_importer.helpers

    with mock.patch.object(roster_importer, "get_service_supabase_client", return_value=db), mock.patch.object(
        helpers, "get_player_info", return_value=dict(ROOKIE_INFO)
    ), mock.patch.object(helpers, "run_nba_request", side_effect=lambda _label, request: career), mock.patch(
        "builtins.print"
    ):
        roster_importer.main()


class NewPlayerGetsComputedRatings(unittest.TestCase):
    def setUp(self):
        self.db = FakeSupabase(
            {
                "player_directory": [{"nba_id": 1642001, "name": "Test Rookie", "team": "BOS", "roster_status": "1"}],
                "players": [],
                "player_awards": [],
            }
        )
        run_roster_import(self.db)
        (self.row,) = self.db.tables["players"]

    def test_career_legacy_is_written_with_the_row(self):
        self.assertIn("career_legacy", self.row)
        self.assertNotEqual(self.row["career_legacy"], LEGACY_COLUMN_DEFAULT)

    def test_career_legacy_is_the_formula_value(self):
        counts, seasons = career_legacy_script.get_award_profile_from_rows([])
        _, expected = career_legacy_script.calculate_career_legacy(counts, seasons, self.row)

        self.assertEqual(self.row["career_legacy"], expected)
        self.assertTrue(22 <= self.row["career_legacy"] < 30)

    def test_star_power_is_import_star_power_from_that_legacy(self):
        self.assertEqual(self.row["star_power"], star_power_script.estimate_star_power(self.row))
        # Not the 70-based value, nor import-nba-stats.py's older formula.
        self.assertNotEqual(self.row["star_power"], star_power_script.estimate_star_power({**self.row, "career_legacy": 70}))
        stats = {"ppg": self.row["ppg"], "apg": self.row["apg"], "rpg": self.row["rpg"], "games": self.row["games"]}
        self.assertNotEqual(self.row["star_power"], roster_importer.helpers.estimate_star_power(stats))

    def test_a_player_without_nba_games_still_gets_ratings(self):
        db = FakeSupabase(
            {
                "player_directory": [{"nba_id": 1642002, "name": "Two Way", "team": "BOS", "roster_status": "1"}],
                "players": [],
                "player_awards": [],
            }
        )

        def no_stats(_label, _request):
            raise KeyError("resultSet")

        with mock.patch.object(roster_importer.helpers, "run_nba_request", side_effect=no_stats), mock.patch.object(
            roster_importer.helpers, "get_player_info", return_value=dict(ROOKIE_INFO)
        ), mock.patch.object(roster_importer, "get_service_supabase_client", return_value=db), mock.patch("builtins.print"):
            roster_importer.main()

        (row,) = db.tables["players"]
        self.assertEqual(row["games"], 0)
        self.assertEqual(row["career_legacy"], formulas.compute_career_legacy(row, []))
        self.assertNotEqual(row["career_legacy"], LEGACY_COLUMN_DEFAULT)
        self.assertEqual(row["star_power"], star_power_script.estimate_star_power(row))

    def test_awards_count(self):
        awards = [{"nba_id": 1642003, "award_type": "all_star", "season": "2026-27", "team_number": None}]
        db = FakeSupabase(
            {
                "player_directory": [{"nba_id": 1642003, "name": "Awarded Rookie", "team": "BOS", "roster_status": "1"}],
                "players": [],
                "player_awards": awards,
            }
        )
        run_roster_import(db)
        (row,) = db.tables["players"]

        self.assertEqual(row["career_legacy"], formulas.compute_career_legacy(row, awards))
        self.assertGreater(row["career_legacy"], self.row["career_legacy"])


def stored_player(nba_id, name, career_legacy, star_power, **stats):
    return {
        "nba_id": nba_id,
        "name": name,
        "games": 18,
        "ppg": 15.0,
        "rpg": 5.5,
        "apg": 2.0,
        "three_percent": 34.1,
        "ft_percent": 78.1,
        "from_year": 2026,
        "to_year": 2026,
        "career_legacy": career_legacy,
        "star_power": star_power,
        **stats,
    }


class Backfill(unittest.TestCase):
    def setUp(self):
        correct = stored_player(3, "Already Right", None, None)
        correct["career_legacy"] = formulas.compute_career_legacy(correct, [])
        correct["star_power"] = formulas.compute_star_power(correct, correct["career_legacy"])
        self.players = [
            stored_player(1, "Defaulted Rookie", 70, 84),
            stored_player(2, "Nudged Rookie", 70.1, 84),  # the #37 re-run's +0.1 on top of the default
            correct,
            stored_player(4, "Missing Legacy", None, 60),
            stored_player(None, "No NBA ID", 70, 84),
        ]

    def test_plans_only_rows_off_the_formula(self):
        changes = backfill.plan_backfill(self.players, [])

        self.assertEqual(sorted(change["nba_id"] for change in changes), [1, 2, 4])
        for change in changes:
            self.assertEqual(change["after"]["career_legacy"], formulas.compute_career_legacy(self.players[0], []))
            self.assertLess(change["after"]["career_legacy"], 30)

    def test_star_power_follows_the_new_legacy(self):
        (change,) = [change for change in backfill.plan_backfill(self.players, []) if change["nba_id"] == 1]

        self.assertEqual(change["before"], {"career_legacy": 70.0, "star_power": 84.0})
        self.assertEqual(
            change["after"]["star_power"],
            star_power_script.estimate_star_power({**self.players[0], "career_legacy": change["after"]["career_legacy"]}),
        )

    def test_applying_is_idempotent(self):
        db = FakeSupabase({"players": [dict(player) for player in self.players], "player_awards": []})
        changes = backfill.plan_backfill(db.tables["players"], [])

        self.assertTrue(all(backfill.apply_change(db, change) for change in changes))
        self.assertEqual(backfill.plan_backfill(db.tables["players"], []), [])

    def test_resumes_where_a_run_stopped(self):
        db = FakeSupabase({"players": [dict(player) for player in self.players], "player_awards": []})
        first, *rest = backfill.plan_backfill(db.tables["players"], [])
        backfill.apply_change(db, first)

        self.assertEqual(
            [change["nba_id"] for change in backfill.plan_backfill(db.tables["players"], [])],
            [change["nba_id"] for change in rest],
        )

    def test_does_not_overwrite_a_newer_write(self):
        db = FakeSupabase({"players": [dict(player) for player in self.players], "player_awards": []})
        (change,) = [change for change in backfill.plan_backfill(db.tables["players"], []) if change["nba_id"] == 1]
        db.tables["players"][0]["career_legacy"] = 41.0  # written by someone else since the read

        self.assertFalse(backfill.apply_change(db, change))
        self.assertEqual(db.tables["players"][0]["career_legacy"], 41.0)


if __name__ == "__main__":
    unittest.main()
