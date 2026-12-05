import { unstable_cache } from "next/cache";
import { shareInFlight } from "../lib/share-in-flight";
import {
  players as localPlayers,
  type Player,
  type PlayerStatProfile,
} from "./court-data";
import {
  getAllSeasonStatRowsByPlayerId,
  getPlayersFromSupabasePage,
  getSupabasePlayerCount,
} from "./supabase-players";
import {
  createPeakContext,
  findTwoSeasonPeak,
  getMaxTeamGamesBySeason,
  withPeakProfile,
} from "../lib/player-peak";
import {
  filterCurrentSeasonPlayers,
  getCurrentRankingMinGames,
  getLatestSeasonLabel,
  getLatestSeasonStartYear,
  withSeasonTeamGames,
} from "../lib/player-season";
import {
  getCachedLeagueThreeRates,
  getCachedSeasonMaxTeamGames,
  getCurrentSeasonProgress,
} from "./season-context-source";
import {
  buildPlayerShareCardSources,
  type PlayerShareCardMode,
} from "../lib/player-share-card";
import { publicPlayerCacheKey, publicPlayerCacheOptions } from "../lib/public-player-cache";

// Same as the API's largest page, so the API and the server read the same cached pages.
const APP_PLAYER_CACHE_PAGE_SIZE = 750;

// Players with their stored stat profiles and roster status. Peaks are added from the
// cached peak map (getTwoSeasonPeakMap), so these pages stay cheap to build.
const getStoredSupabasePlayerPage = shareInFlight(
  unstable_cache(
    async (page: number, limit: number) => {
      const result = await getPlayersFromSupabasePage(page, limit);

      // No players at all: serve the fallback players below, without storing that.
      if (page === 1 && result.players.length === 0) {
        throw new Error("The players table is empty.");
      }

      return result;
    },
    // v8: fallback players are never stored (the entry no longer has isFallback).
    // v7: a null career_legacy maps to no rating instead of 30 (issue #43).
    publicPlayerCacheKey("statcourt-public-players-v8"),
    publicPlayerCacheOptions,
  ),
);

// With the database unreachable: the built-in fallback players on page 1 (they have no
// season data), nothing after it. Never cached, so the next request tries again.
async function getCachedSupabasePlayerPage(page: number, limit: number) {
  try {
    return { ...(await getStoredSupabasePlayerPage(page, limit)), isFallback: false };
  } catch (error) {
    console.error("Failed to load players; using fallback players", error);

    return {
      players: page === 1 ? localPlayers : [],
      hasMore: false,
      isFallback: true,
    };
  }
}

const getCachedPlayerCount = shareInFlight(
  unstable_cache(
    async () => getSupabasePlayerCount(),
    publicPlayerCacheKey("statcourt-player-count-v1"),
    publicPlayerCacheOptions,
  ),
);

// Every player page, requested in parallel once the player count is known.
async function getBasePlayers() {
  const count = await getCachedPlayerCount();
  const pageCount = Math.max(1, Math.ceil(count / APP_PLAYER_CACHE_PAGE_SIZE));
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, index) =>
      getCachedSupabasePlayerPage(index + 1, APP_PLAYER_CACHE_PAGE_SIZE),
    ),
  );

  // If players were added since the count was cached, keep reading.
  while (pages.at(-1)?.hasMore) {
    pages.push(
      await getCachedSupabasePlayerPage(pages.length + 1, APP_PLAYER_CACHE_PAGE_SIZE),
    );
  }

  return {
    players: pages.flatMap((page) => page.players),
    isFallback: pages.some((page) => page.isFallback),
  };
}

// Every player's two-season peak (app/lib/player-peak.ts), computed once from all
// season rows and cached for a day. Player pages, rankings, share cards and OG
// images all read this one result. Stored as [players.id, peak] pairs.
const getCachedTwoSeasonPeaks = shareInFlight(
  unstable_cache(
    async (): Promise<[number, PlayerStatProfile][]> => {
      const [base, seasonData, leagueThreeRates] = await Promise.all([
        getBasePlayers(),
        getAllSeasonStatRowsByPlayerId(),
        getCachedLeagueThreeRates(),
      ]);

      // Don't store an empty map for a day because the database was unreachable.
      if (base.isFallback) throw new Error("Could not load players for the peak map.");

      const context = createPeakContext(
        getMaxTeamGamesBySeason(seasonData.allRows),
        undefined,
        leagueThreeRates,
      );
      const peaks: [number, PlayerStatProfile][] = [];

      for (const player of base.players) {
        const peak = findTwoSeasonPeak(
          player,
          seasonData.rowsByPlayerId.get(player.id) ?? [],
          context,
        );

        if (peak) peaks.push([player.id, peak]);
      }

      return peaks;
    },
    // v2: peaks carry threePointVolumeIndex.
    publicPlayerCacheKey("statcourt-two-season-peaks-v2"),
    publicPlayerCacheOptions,
  ),
);

// Concurrent cold requests (e.g. the client's parallel page fetches) share one build
// of the peak map instead of each starting their own.
let pendingPeakMap: Promise<Map<number, PlayerStatProfile>> | null = null;

function getTwoSeasonPeakMap() {
  pendingPeakMap ??= getCachedTwoSeasonPeaks()
    .then((entries) => new Map(entries))
    .finally(() => {
      pendingPeakMap = null;
    });

  return pendingPeakMap;
}

type SeasonProgress = Awaited<ReturnType<typeof getCurrentSeasonProgress>>;

// Each player's two-season peak, and the in-progress season's team games on current
// profiles (for the current-mode shooting floors).
function withPeaks(
  players: Player[],
  peakMap: Map<number, PlayerStatProfile>,
  progress: SeasonProgress,
) {
  return players.map((player) =>
    withSeasonTeamGames(
      withPeakProfile(player, peakMap.get(player.id) ?? null),
      progress.season,
      progress.maxTeamGames,
    ),
  );
}

export async function getAppPlayerPage(page: number, limit: number) {
  if (process.env.NEXT_PUBLIC_USE_SUPABASE_PLAYERS !== "true") {
    const start = (page - 1) * limit;

    return {
      players: localPlayers.slice(start, start + limit),
      total: localPlayers.length,
      hasMore: start + limit < localPlayers.length,
    };
  }

  // Start the peak map and count while the page loads; they aren't needed for
  // fallback players, so failures are only surfaced when they are.
  const peakMapPromise = getTwoSeasonPeakMap();
  const countPromise = getCachedPlayerCount();
  const progressPromise = getCurrentSeasonProgress();

  peakMapPromise.catch(() => {});
  countPromise.catch(() => {});
  progressPromise.catch(() => {});

  const result = await getCachedSupabasePlayerPage(page, limit);

  if (result.isFallback) {
    return { players: result.players, total: null, hasMore: result.hasMore };
  }

  const [peakMap, total, progress] = await Promise.all([peakMapPromise, countPromise, progressPromise]);

  return {
    players: withPeaks(result.players, peakMap, progress),
    total,
    hasMore: result.hasMore,
  };
}

async function loadAppPlayersUncached() {
  if (process.env.NEXT_PUBLIC_USE_SUPABASE_PLAYERS !== "true") {
    return { players: localPlayers, isFallback: false };
  }

  const peakMapPromise = getTwoSeasonPeakMap();
  const progressPromise = getCurrentSeasonProgress();

  peakMapPromise.catch(() => {});
  progressPromise.catch(() => {});

  const base = await getBasePlayers();

  return base.isFallback
    ? base
    : {
        players: withPeaks(base.players, await peakMapPromise, await progressPromise),
        isFallback: false,
      };
}

// Concurrent callers (every page of a build, or a burst of requests) share one load,
// and pages rendered within a minute reuse it (never the fallback players).
const loadAppPlayers = shareInFlight(loadAppPlayersUncached, {
  reuseForMs: 60_000,
  reuseIf: (result) => !result.isFallback,
});

export async function getAppPlayers() {
  return (await loadAppPlayers()).players;
}

// Every player, or a throw when only the fallback players are available: for cache
// functions (no entry is built from them, see public-player-cache.ts) and for
// prerendered player pages (the build fails instead of shipping fallback data).
export async function getAppPlayersStrict() {
  const { players, isFallback } = await loadAppPlayers();

  if (isFallback) throw new Error("Could not load players.");

  return players;
}

// Current Season ranking rules from the data: the newest season, the most games any
// team has played in it, and the resulting minimum games to be ranked.
export const getAppCurrentSeasonRules = shareInFlight(
  unstable_cache(
    async () => {
      const players = await getAppPlayersStrict();
      const seasonLabel = getLatestSeasonLabel(players);
      const maxTeamGames = seasonLabel
        ? // Throws on a database error (nothing is stored); 0 means no games yet.
          (await getCachedSeasonMaxTeamGames(seasonLabel)) || null
        : null;

      return {
        seasonLabel,
        maxTeamGames,
        minGames: getCurrentRankingMinGames(
          players,
          getLatestSeasonStartYear(players),
          maxTeamGames,
        ),
      };
    },
    publicPlayerCacheKey("statcourt-current-season-rules-v1"),
    publicPlayerCacheOptions,
  ),
);

const getCachedCurrentSeasonPlayers = shareInFlight(
  unstable_cache(
    async () => {
      const [players, rules] = await Promise.all([
        getAppPlayersStrict(),
        getAppCurrentSeasonRules(),
      ]);

      return filterCurrentSeasonPlayers(players, {
        maxTeamGames: rules.maxTeamGames,
      });
    },
    // v7: a null career_legacy maps to no rating instead of 30 (issue #43).
    publicPlayerCacheKey("statcourt-current-season-players-v7"),
    publicPlayerCacheOptions,
  ),
);

export async function getAppCurrentSeasonPlayerPage(page: number, limit: number) {
  const players = await getCachedCurrentSeasonPlayers();
  const start = (page - 1) * limit;

  return {
    players: players.slice(start, start + limit),
    total: players.length,
    hasMore: start + limit < players.length,
  };
}

// Lightweight name/ID list for canonical player URLs (layout metadata, sitemap).
export const getAppPlayerSlugSources = shareInFlight(
  unstable_cache(
    async () =>
      (await getAppPlayersStrict()).map((player) => ({
        name: player.name,
        nbaId: player.nbaId ?? null,
      })),
    publicPlayerCacheKey("statcourt-player-slug-sources-v1"),
    publicPlayerCacheOptions,
  ),
);

// Name, team, position, four stats, overall rating and all-time rank per player for
// one stat mode, so each image request reads a small cached list instead of every
// player's full stats. Cached per mode to keep each entry small.
export const getAppPlayerShareCardSources = shareInFlight(
  unstable_cache(
    async (mode: PlayerShareCardMode = "peak") => {
      const [players, rules] = await Promise.all([
        getAppPlayersStrict(),
        getAppCurrentSeasonRules(),
      ]);

      return buildPlayerShareCardSources(players, mode, {
        maxTeamGames: rules.maxTeamGames,
      });
    },
    publicPlayerCacheKey("statcourt-player-share-cards-v6"),
    publicPlayerCacheOptions,
  ),
  // Every player page's description reads this; reuse it across pages for a minute.
  { reuseForMs: 60_000 },
);
