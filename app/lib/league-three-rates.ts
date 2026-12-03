import { LEAGUE_THREE_RATES_COMPLETED } from "./league-three-rates-data";
import { getSeasonStartYear } from "./player-season";

// League three-point attempts per player-game, by season: the "average player" behind
// threePointVolumeIndex (era-relative volume for the shooting rating). Completed seasons
// never change, so they're a generated table (scripts/build-league-three-rates.ts);
// only seasons newer than the table (the one in progress) are read live, which is one
// small query. Same rule as getLeagueThreeRates and scripts/career_totals.py: a traded
// season counts once (its team rows here, which add up to the "TOT" row).

export function formatSeasonLabel(startYear: number) {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

// Seasons after the generated table, up to and including the newest one in the data.
export function getSeasonsAfterTable(
  newestSeason: string | null,
  table: Readonly<Record<string, number>> = LEAGUE_THREE_RATES_COMPLETED,
) {
  const newestYear = getSeasonStartYear(newestSeason);

  if (newestYear === null) return [];

  const tableYears = Object.keys(table)
    .map((season) => getSeasonStartYear(season))
    .filter((year): year is number => year !== null);
  const lastTableYear = tableYears.length > 0 ? Math.max(...tableYears) : newestYear - 1;
  const seasons: string[] = [];

  for (let year = lastTableYear + 1; year <= newestYear; year += 1) {
    seasons.push(formatSeasonLabel(year));
  }

  return seasons;
}

// Rates from team rows (no "TOT" rows), counting only rows where threes were tracked.
export function getRatesFromTeamRows(
  rows: readonly { season: string; games: number | null; fg3a: number | null }[],
) {
  const attempts = new Map<string, number>();
  const games = new Map<string, number>();

  for (const row of rows) {
    if (typeof row.fg3a !== "number" || !row.games) continue;

    attempts.set(row.season, (attempts.get(row.season) ?? 0) + row.fg3a);
    games.set(row.season, (games.get(row.season) ?? 0) + row.games);
  }

  return [...attempts].map(([season, total]) => [season, total / (games.get(season) ?? 1)] as const);
}

// The table plus live seasons, as [season, rate] pairs.
export function mergeLeagueThreeRates(
  live: readonly (readonly [string, number])[],
  table: Readonly<Record<string, number>> = LEAGUE_THREE_RATES_COMPLETED,
): [string, number][] {
  return [...Object.entries(table), ...live.map(([season, rate]) => [season, rate] as [string, number])];
}
