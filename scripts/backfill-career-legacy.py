"""Backfill career_legacy and star_power for players whose stored legacy isn't what
the formula gives them (issue #43: rookies stored with the old column default, 70).

Targets players whose career_legacy is null or differs from import-career-legacy.py's
formula by 0.05 or more, and writes that legacy plus the star power
import-star-power.py computes from it. Nothing else changes.

Dry run by default, with the public anon key (it can't write):
    python -u scripts/backfill-career-legacy.py
Write the changes (service role key):
    python -u scripts/backfill-career-legacy.py --apply

Idempotent and resumable: a written player matches the formula, so a re-run skips it,
and an interrupted run picks up the rest. Each update only applies if career_legacy
still holds the value read, so it never overwrites a newer write. --apply saves every
before/after to backups/career-legacy-backfill-<stamp>.json first, for rollback.
"""

import argparse
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from player_rating_formulas import compute_career_legacy, compute_star_power

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

PLAYER_COLUMNS = (
    "nba_id, name, games, ppg, rpg, apg, three_percent, ft_percent, from_year, to_year, "
    "career_legacy, star_power, playoff_games, playoff_seasons, playoff_points, "
    "playoff_rebounds, playoff_assists, playoff_ts_percent"
)
LEGACY_TOLERANCE = 0.05
# More targets than this points at a formula change rather than missed rows: stop.
DEFAULT_MAX_TARGETS = 100


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--apply", action="store_true", help="write the changes (default: dry run)")
    parser.add_argument("--limit", type=int, help="write at most this many players this run")
    parser.add_argument("--sample", type=int, default=15, help="players to show in the summary")
    parser.add_argument("--max-targets", type=int, default=DEFAULT_MAX_TARGETS)

    return parser.parse_args(argv)


def fetch_all(query_fn, page_size=1000):
    rows, start = [], 0

    while True:
        page = query_fn().range(start, start + page_size - 1).execute().data or []
        rows.extend(page)

        if len(page) < page_size:
            return rows

        start += page_size


def to_float(value):
    return None if value is None else float(value)


def plan_backfill(players, award_rows):
    """The changes to make: one dict per player whose legacy is null or off the formula."""
    awards_by_id = defaultdict(list)

    for row in award_rows:
        awards_by_id[row["nba_id"]].append(row)

    changes = []

    for player in players:
        if player.get("nba_id") is None:
            continue

        stored_legacy = to_float(player.get("career_legacy"))
        career_legacy = compute_career_legacy(player, awards_by_id[player["nba_id"]])

        if stored_legacy is not None and abs(stored_legacy - career_legacy) < LEGACY_TOLERANCE:
            continue

        changes.append(
            {
                "nba_id": player["nba_id"],
                "name": player["name"],
                "from_year": player.get("from_year"),
                "before": {"career_legacy": stored_legacy, "star_power": to_float(player.get("star_power"))},
                "after": {"career_legacy": career_legacy, "star_power": compute_star_power(player, career_legacy)},
            }
        )

    return sorted(changes, key=lambda change: (change["before"]["star_power"] or 0) - change["after"]["star_power"], reverse=True)


def apply_change(supabase, change):
    """Write one change; False when the stored legacy moved since it was read."""
    stored_legacy = change["before"]["career_legacy"]
    query = supabase.table("players").update(change["after"]).eq("nba_id", change["nba_id"])
    query = query.is_("career_legacy", "null") if stored_legacy is None else query.eq("career_legacy", stored_legacy)

    return bool(query.execute().data)


def print_summary(changes, total_players, sample):
    print(f"-- {total_players} players read, {len(changes)} to change")

    if not changes:
        return

    by_before = defaultdict(int)

    for change in changes:
        by_before[change["before"]["career_legacy"]] += 1

    print("-- stored career_legacy of the targets: " + ", ".join(f"{value}: {count}" for value, count in sorted(by_before.items(), key=lambda item: -item[1])))
    legacy_after = sorted(change["after"]["career_legacy"] for change in changes)
    star_drop = sorted((change["before"]["star_power"] or 0) - change["after"]["star_power"] for change in changes)
    print(f"-- career_legacy after: {legacy_after[0]} to {legacy_after[-1]} (median {legacy_after[len(legacy_after) // 2]})")
    print(f"-- star_power drop: {star_drop[0]:+g} to {star_drop[-1]:+g} (median {star_drop[len(star_drop) // 2]:+g})")
    print(f"-- {'player':<26} {'from':>4}  {'legacy before -> after':>22}  {'star before -> after':>20}")

    for change in changes[:sample]:
        before, after = change["before"], change["after"]
        print(
            f"-- {change['name']:<26} {change['from_year'] or '':>4}  "
            f"{str(before['career_legacy']):>9} -> {after['career_legacy']:<9}  "
            f"{str(before['star_power']):>8} -> {after['star_power']:<8}"
        )


def main(argv=None):
    args = parse_args(argv)

    from pipeline_common import get_public_supabase_client, get_service_supabase_client

    supabase = get_service_supabase_client() if args.apply else get_public_supabase_client()
    players = fetch_all(lambda: supabase.table("players").select(PLAYER_COLUMNS).not_.is_("nba_id", "null").order("nba_id"))
    awards = fetch_all(lambda: supabase.table("player_awards").select("nba_id, award_type, season, team_number").order("id"))
    changes = plan_backfill(players, awards)
    print_summary(changes, len(players), args.sample)

    if len(changes) > args.max_targets:
        print(f"-- Stopping: {len(changes)} targets is more than --max-targets {args.max_targets}. Check the formula before raising it.")
        return 1

    if not args.apply:
        print("-- Dry run: nothing written. Re-run with --apply to write.")
        return 0

    batch = changes[: args.limit] if args.limit else changes

    if not batch:
        return 0

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    log_path = Path("backups") / f"career-legacy-backfill-{stamp}.json"
    log_path.parent.mkdir(exist_ok=True)
    log_path.write_text(json.dumps(batch, indent=2), encoding="utf-8")
    print(f"-- Saved before/after for {len(batch)} players to {log_path}")

    written = skipped = 0

    for change in batch:
        if apply_change(supabase, change):
            written += 1
        else:
            skipped += 1
            print(f"-- Skipped {change['name']}: career_legacy changed since it was read")

    print(f"-- Done. Wrote {written}, skipped {skipped}, {len(changes) - len(batch)} left for the next run.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
