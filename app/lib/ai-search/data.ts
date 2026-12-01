import "server-only";

import { unstable_cache } from "next/cache";
import type { Player } from "../../components/court-data";
import {
  getAppCurrentSeasonPlayerPage,
  getAppPlayers,
} from "../../components/player-data-source";
import {
  getCompactSeasonRows,
  getMaxSeasonPlayerId,
  toSeasonStatRowFromCompact,
} from "../../components/supabase-players";
import type { SeasonStatRow } from "../player-peak";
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
// Player ids per data-cache chunk: ~3k compact rows, a few hundred KB (Vercel's data
// cache takes items up to 2 MB).
const SEASON_CHUNK_IDS = 500;

// Season rows (~30k) are cached in Next's data cache in player-id chunks, so a new
// server instance reads them from the cache instead of ~31 Supabase pages; Supabase is
// read about once an hour. Bump the key versions if CompactSeasonRow changes.
const getCachedMaxSeasonPlayerId = unstable_cache(
  async () => getMaxSeasonPlayerId(),
  ["statcourt-ai-search-season-max-id-v1"],
  { revalidate: 3600, tags: ["statcourt-public-players"] },
);

const getCachedSeasonChunk = unstable_cache(
  async (chunk: number) =>
    getCompactSeasonRows(chunk * SEASON_CHUNK_IDS, (chunk + 1) * SEASON_CHUNK_IDS),
  ["statcourt-ai-search-season-rows-v1"],
  { revalidate: 3600, tags: ["statcourt-public-players"] },
);

// The built season lines also stay in memory per instance for an hour.
let seasonCache: { value: ReadonlyMap<number, SeasonLine[]>; expiresAt: number } | null =
  null;
let pendingSeasons: Promise<ReadonlyMap<number, SeasonLine[]>> | null = null;

async function loadSeasons() {
  const maxPlayerId = await getCachedMaxSeasonPlayerId();
  const chunkCount = Math.floor(maxPlayerId / SEASON_CHUNK_IDS) + 1;
  const chunks = await Promise.all(
    Array.from({ length: chunkCount }, (_, chunk) => getCachedSeasonChunk(chunk)),
  );
  const rowsByPlayerId = new Map<number, SeasonStatRow[]>();
  const allRows: SeasonStatRow[] = [];

  for (const row of chunks.flat()) {
    const seasonRow = toSeasonStatRowFromCompact(row);
    const playerRows = rowsByPlayerId.get(row[0]);

    allRows.push(seasonRow);

    if (playerRows) playerRows.push(seasonRow);
    else rowsByPlayerId.set(row[0], [seasonRow]);
  }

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
