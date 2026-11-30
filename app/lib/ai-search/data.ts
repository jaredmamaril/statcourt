import "server-only";

import type { Player } from "../../components/court-data";
import {
  getAppCurrentSeasonPlayerPage,
  getAppPlayers,
} from "../../components/player-data-source";
import { getAllSeasonStatRowsByPlayerId } from "../../components/supabase-players";
import { buildSeasonLines, type SeasonLine } from "./seasons";

export type { SeasonLine };

// The only data the AI search tools read: the public player data the app already
// serves (players, stat profiles, roster status, season rows), through the same cached
// readers. No user tables, no SQL from the model.

export type AiSearchData = {
  // Every player the app shows, with two-season peaks.
  getPlayers(): Promise<Player[]>;
  // Players eligible for Current Season rankings.
  getCurrentSeasonPlayers(): Promise<Player[]>;
  // Each player's seasons (traded seasons as one "TOT" line), oldest first.
  getSeasons(): Promise<ReadonlyMap<number, SeasonLine[]>>;
};

const SEASON_CACHE_MS = 60 * 60 * 1000;

// Season rows are ~30k rows (several MB), too large for the data cache, so the summary
// is kept in memory per server instance for an hour, like the data cache's revalidate.
let seasonCache: { value: ReadonlyMap<number, SeasonLine[]>; expiresAt: number } | null =
  null;
let pendingSeasons: Promise<ReadonlyMap<number, SeasonLine[]>> | null = null;

async function loadSeasons() {
  const { rowsByPlayerId, allRows } = await getAllSeasonStatRowsByPlayerId();

  return buildSeasonLines(rowsByPlayerId, allRows);
}

export const aiSearchData: AiSearchData = {
  getPlayers: () => getAppPlayers(),

  async getCurrentSeasonPlayers() {
    return (await getAppCurrentSeasonPlayerPage(1, Number.MAX_SAFE_INTEGER)).players;
  },

  async getSeasons() {
    if (seasonCache && seasonCache.expiresAt > Date.now()) return seasonCache.value;

    pendingSeasons ??= loadSeasons()
      .then((value) => {
        seasonCache = { value, expiresAt: Date.now() + SEASON_CACHE_MS };

        return value;
      })
      .finally(() => {
        pendingSeasons = null;
      });

    return pendingSeasons;
  },
};
