"""The career legacy and star power formulas, for scripts that write a player row.

The formulas live in import-career-legacy.py and import-star-power.py; this loads
those files so new rows (import-missing-roster-players.py) and the backfill
(backfill-career-legacy.py) get exactly what those scripts print. Star power reads
career legacy, so compute legacy first.

players.career_legacy has no column default (scripts/players-career-legacy-default.sql):
a row written without it stays null, which shows as "—" in the app.
"""

import importlib.util
from pathlib import Path

SCRIPTS = Path(__file__).parent


def _load(module_name, file_name):
    spec = importlib.util.spec_from_file_location(module_name, SCRIPTS / file_name)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    return module


career_legacy_script = _load("import_career_legacy", "import-career-legacy.py")
star_power_script = _load("import_star_power", "import-star-power.py")


def compute_career_legacy(player, award_rows):
    """career_legacy for a players row and its player_awards rows."""
    counts, seasons = career_legacy_script.get_award_profile_from_rows(award_rows)
    _, career_legacy = career_legacy_script.calculate_career_legacy(counts, seasons, player)

    return career_legacy


def compute_star_power(player, career_legacy):
    return star_power_script.estimate_star_power({**player, "career_legacy": career_legacy})


def compute_ratings(player, award_rows):
    """(career_legacy, star_power) for a players row."""
    career_legacy = compute_career_legacy(player, award_rows)

    return career_legacy, compute_star_power(player, career_legacy)


def get_award_rows(supabase, nba_id):
    return (
        supabase.table("player_awards")
        .select("award_type, season, team_number")
        .eq("nba_id", nba_id)
        .execute()
        .data
        or []
    )
