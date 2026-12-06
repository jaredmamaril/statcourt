import { unstable_cache } from "next/cache";
import { shareInFlight } from "../lib/share-in-flight";
import {
  getNewestSeasonFromSupabase,
  getSeasonMaxTeamGamesStrict,
  getSeasonThreeAttemptRows,
} from "./supabase-players";
import {
  getRatesFromTeamRows,
  getSeasonsAfterTable,
  mergeLeagueThreeRates,
} from "../lib/league-three-rates";
import { publicPlayerCacheKey, publicPlayerCacheOptions } from "../lib/public-player-cache";

// Small season-wide lookups shared by player pages and the all-players data, each its
// own cache entry (kept for the deployment), so a player page never waits on a cache that
// loads every player or season row.

const cacheOptions = publicPlayerCacheOptions;

// The newest season in the data (in progress).
export const getCachedNewestSeason = shareInFlight(
  unstable_cache(
    async () => getNewestSeasonFromSupabase(),
    publicPlayerCacheKey("statcourt-newest-season-v1"),
    cacheOptions,
  ),
);

// Most games any team has played in a season.
export const getCachedSeasonMaxTeamGames = shareInFlight(
  unstable_cache(
    async (season: string) => getSeasonMaxTeamGamesStrict(season),
    publicPlayerCacheKey("statcourt-season-max-team-games-v1"),
    cacheOptions,
  ),
);

// League three-point attempts per player-game by season, as [season, rate] pairs: the
// generated table for completed seasons plus the newer season(s), read live (one small
// query for the season in progress).
export const getCachedLeagueThreeRates = shareInFlight(
  unstable_cache(
    async (): Promise<[string, number][]> => {
      const newest = await getCachedNewestSeason();
      const rows = await getSeasonThreeAttemptRows(getSeasonsAfterTable(newest));

      return mergeLeagueThreeRates(getRatesFromTeamRows(rows));
    },
    publicPlayerCacheKey("statcourt-league-three-rates-v1"),
    cacheOptions,
  ),
);

// The season in progress and how far along it is (most games any team has played),
// for the current-mode shooting floors.
export async function getCurrentSeasonProgress() {
  const season = await getCachedNewestSeason();

  return { season, maxTeamGames: season ? await getCachedSeasonMaxTeamGames(season) : null };
}
