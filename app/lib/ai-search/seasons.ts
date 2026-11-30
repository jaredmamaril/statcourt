import {
  consolidateSeasons,
  createPeakContext,
  getMaxTeamGamesBySeason,
  getSeasonMinGames,
  getSeasonStats,
  type SeasonStatRow,
} from "../player-peak";

export type SeasonLine = ReturnType<typeof getSeasonStats> & {
  // Meets the season's minimum games (app/lib/player-peak.ts): 50% of the most team
  // games, or 25% for the season in progress.
  qualifies: boolean;
};

// Each player's seasons (traded seasons as one "TOT" line), oldest first, with stats
// from totals and the same qualifying rule as the two-season peak.
export function buildSeasonLines(
  rowsByPlayerId: ReadonlyMap<number, readonly SeasonStatRow[]>,
  allRows: readonly SeasonStatRow[],
) {
  const context = createPeakContext(getMaxTeamGamesBySeason(allRows));
  const seasons = new Map<number, SeasonLine[]>();

  for (const [playerId, rows] of rowsByPlayerId) {
    seasons.set(
      playerId,
      consolidateSeasons(rows).map((season) => ({
        ...getSeasonStats(season),
        qualifies: season.games >= getSeasonMinGames(season.season, context),
      })),
    );
  }

  return seasons;
}
