import argparse
import json
import os
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

#$env:PYTHONIOENCODING="utf-8"
#python -u scripts/import-star-power.py > scripts/star-power-output.sql
# Only values that change (run after career legacy, which this score reads):
#python -u scripts/import-star-power.py --changed-only > scripts/star-power-output.sql
# Only the change the new career stats (and career legacy) cause, keeping any other
# difference between the stored value and today's formula:
#python -u scripts/import-star-power.py --baseline-file backups/player-tables-<stamp>/players.json > scripts/star-power-output.sql


def load_env_file():
    env_path = Path(".env.local")

    if not env_path.exists():
        return

    for line in env_path.read_text().splitlines():
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        os.environ.setdefault(key, value.strip().strip('"'))


def get_supabase_client():
    from supabase import create_client

    load_env_file()

    url = os.environ["NEXT_PUBLIC_SUPABASE_URL"]
    key = os.environ["NEXT_PUBLIC_SUPABASE_ANON_KEY"]

    return create_client(url, key)


def get_players():
    supabase = get_supabase_client()

    rows = []
    page_size = 1000
    start = 0

    while True:
        response = (
            supabase.table("players")
            .select(
                "nba_id, name, ppg, rpg, apg, games, "
                "three_percent, ft_percent, career_legacy, star_power"
            )
            .not_.is_("nba_id", "null")
            .range(start, start + page_size - 1)
            .execute()
        )

        rows.extend(response.data)

        if len(response.data) < page_size:
            break

        start += page_size

    return rows


def estimate_star_power(player):
    ppg = float(player.get("ppg") or 0)
    apg = float(player.get("apg") or 0)
    three_percent = float(player.get("three_percent") or 0)
    ft_percent = float(player.get("ft_percent") or 0)
    games = int(player.get("games") or 0)
    career_legacy = float(player.get("career_legacy") or 0)

    score = 35

    # Scoring presence
    score += min(ppg * 0.9, 27)

    # Creation / offensive control
    score += min(apg * 1.25, 12)

    # Shooting gravity
    if three_percent >= 40 and ft_percent >= 85:
        score += 8
    elif three_percent >= 37 and ft_percent >= 80:
        score += 5
    elif three_percent >= 34:
        score += 2

    # Superstar scoring thresholds
    if ppg >= 30:
        score += 7
    elif ppg >= 27:
        score += 5
    elif ppg >= 24:
        score += 3
    elif ppg >= 20:
        score += 1

    if ppg >= 25 and apg >= 5:
        score += 5
    elif ppg >= 23 and apg >= 4:
        score += 3

    # Longevity
    if games >= 1000:
        score += 5
    elif games >= 750:
        score += 3
    elif games >= 500:
        score += 1
    elif games < 200:
        score -= 5

    # Icon boost for very high legacy + major scoring/playmaking profile
    if career_legacy >= 95 and (ppg >= 23 or apg >= 7):
        score += 3
    elif career_legacy >= 90 and (ppg >= 22 or apg >= 7):
        score += 2

    # Resume helps, but does not fully control star power
    score += max(0, career_legacy - 55) * 0.35

    return round(max(25, min(score, 100)))


# The columns this score reads; --baseline-file swaps in their old values.
STAT_COLUMNS = ("ppg", "apg", "games", "three_percent", "ft_percent", "career_legacy")


def stats_caused_star_power(stored, new_score, baseline_score):
    """The stored value moved by what the new stats change, or None when they change
    nothing (any other gap between stored and today's formula is kept)."""
    delta = new_score - baseline_score

    if stored is None or delta == 0:
        return None

    return int(min(100, max(25, round(float(stored) + delta))))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Print star_power updates as SQL.")
    parser.add_argument("--changed-only", action="store_true", help="only print updates whose value changes")
    parser.add_argument(
        "--baseline-file",
        help="players.json from before a stats change: write stored + (score now - score with the "
        "baseline stats and career legacy), and only where that difference isn't 0",
    )
    args = parser.parse_args(argv)
    players = get_players()
    baseline = None

    if args.baseline_file:
        rows = json.loads(open(args.baseline_file, encoding="utf-8").read())
        baseline = {int(row["nba_id"]): row for row in rows if row.get("nba_id") is not None}

    for player in players:
        nba_id = player["nba_id"]
        name = player["name"]
        star_power = estimate_star_power(player)

        if baseline is not None:
            old = {**player, **{column: baseline.get(nba_id, {}).get(column) for column in STAT_COLUMNS}}
            star_power = stats_caused_star_power(player.get("star_power"), star_power, estimate_star_power(old))

            if star_power is None:
                continue
        elif args.changed_only and player.get("star_power") is not None and float(player["star_power"]) == star_power:
            continue

        print(f"-- {name}")
        print(
            f"update public.players "
            f"set star_power = {star_power} "
            f"where nba_id = {nba_id};"
        )
        print()


if __name__ == "__main__":
    main()