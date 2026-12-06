import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { shareInFlight } from "../lib/share-in-flight";
import { players as localPlayers, type Player } from "./court-data";
import { getAppPlayersStrict } from "./player-data-source";
import { getSupabasePlayerSlugIndex } from "./supabase-players";
import { getCachedNewestSeason } from "./season-context-source";
import {
  getCanonicalPlayerSlug,
  getDuplicatePlayerSlugs,
  matchPlayerSlug,
  type PlayerSlugMatch,
} from "../lib/player-slug";
import { publicPlayerCacheKey, publicPlayerCacheOptions } from "../lib/public-player-cache";

// Players for the player pages (prerendered at build) and share images. Each player
// comes from the cached list of every player (getAppPlayersStrict): the same stat
// profiles, two-season peaks and current-season team games the rankings use. Building
// every player page then reads a few cached queries in total, not several per player.

const getCachedPlayerSlugIndex = shareInFlight(
  unstable_cache(
    async () => getSupabasePlayerSlugIndex(),
    publicPlayerCacheKey("statcourt-player-slug-index-v1"),
    publicPlayerCacheOptions,
  ),
  { reuseForMs: 60_000 },
);

// Every player by ID, built once per players list (pages rendered back to back share
// one). Throws when only the built-in fallback players are available, so a page is
// never built from them.
const playersByIdCache = new WeakMap<readonly Player[], Map<number, Player>>();

const getPlayersById = cache(async (): Promise<Map<number, Player>> => {
  const players = await getAppPlayersStrict();
  let playersById = playersByIdCache.get(players);

  if (!playersById) {
    playersById = new Map(players.map((player) => [player.id, player]));
    playersByIdCache.set(players, playersById);
  }

  return playersById;
});

export type PlayerSlugIndex = { id: number; name: string; nbaId: number | null }[];

export type PlayerForSlug = {
  // The one player the slug names; null when it names none, or several (ambiguous).
  player: Player | null;
  // How the slug matched: the canonical slug to redirect to, or the players a bare
  // shared name (e.g. "mike-james") could mean.
  match: PlayerSlugMatch<PlayerSlugIndex[number]>;
  // Every player's name and NBA ID, for canonical links (duplicate names).
  slugIndex: PlayerSlugIndex;
  // Set when the database couldn't be reached and fallback data is shown.
  loadError: string | null;
  // The newest season in the data (e.g. "2026-27"), null without season data.
  newestSeason: string | null;
};

function toSlugIndex(players: readonly Player[]): PlayerSlugIndex {
  return players.map((player) => ({
    id: player.id,
    name: player.name,
    nbaId: player.nbaId ?? null,
  }));
}

function getFallbackPlayerForSlug(slug: string, loadError: string | null): PlayerForSlug {
  const slugIndex = toSlugIndex(localPlayers);
  const match = matchPlayerSlug(slugIndex, slug);

  return {
    player:
      match.status === "found"
        ? localPlayers.find((player) => player.id === match.player.id) ?? null
        : null,
    match,
    slugIndex,
    loadError,
    newestSeason: null,
  };
}

// Resolves /players/{slug} (clean slug, slug-{nbaId}, or encoded name) to one player.
// Wrapped in React cache so the page and generateMetadata share one lookup per request.
export const getPlayerForSlug = cache(async (slug: string): Promise<PlayerForSlug> => {
  if (process.env.NEXT_PUBLIC_USE_SUPABASE_PLAYERS !== "true") {
    return getFallbackPlayerForSlug(slug, null);
  }

  try {
    const [slugIndex, newestSeason] = await Promise.all([
      getCachedPlayerSlugIndex(),
      getCachedNewestSeason(),
    ]);
    const match = matchPlayerSlug(slugIndex, slug);

    return {
      player:
        match.status === "found"
          ? ((await getPlayersById()).get(match.player.id) ?? null)
          : null,
      match,
      slugIndex,
      loadError: null,
      newestSeason,
    };
  } catch (error) {
    console.error("Failed to load player profile", error);

    return getFallbackPlayerForSlug(slug, "Could not load player database.");
  }
});

// The players behind an ambiguous slug (the "Which Mike James?" page), from the same
// cached players as the player page.
export async function getPlayersForSlugEntries(
  entries: readonly PlayerSlugIndex[number][],
): Promise<Player[]> {
  const fromLocalPlayers = () =>
    entries
      .map((entry) => localPlayers.find((player) => player.id === entry.id))
      .filter((player): player is Player => Boolean(player));

  if (process.env.NEXT_PUBLIC_USE_SUPABASE_PLAYERS !== "true") {
    return fromLocalPlayers();
  }

  try {
    const playersById = await getPlayersById();

    return entries
      .map((entry) => playersById.get(entry.id))
      .filter((player): player is Player => Boolean(player));
  } catch (error) {
    console.error("Failed to load players for an ambiguous slug", error);

    return fromLocalPlayers();
  }
}

async function getRoutingSlugIndex(): Promise<PlayerSlugIndex> {
  return process.env.NEXT_PUBLIC_USE_SUPABASE_PLAYERS === "true"
    ? getCachedPlayerSlugIndex()
    : toSlugIndex(localPlayers);
}

// Every /players/{slug} page, prerendered at build (anything else is a 404): each
// player's canonical slug, plus each name shared by several players (the "Which Mike
// James?" page). Throws if the players can't be loaded, which fails the build instead
// of deploying a site without player pages.
export async function getPlayerPageSlugs(): Promise<string[]> {
  const slugIndex = await getRoutingSlugIndex();
  const duplicateSlugs = getDuplicatePlayerSlugs(slugIndex);

  return [
    ...new Set([
      ...slugIndex.map((player) => getCanonicalPlayerSlug(player, duplicateSlugs)),
      ...duplicateSlugs,
    ]),
  ];
}

// [name, nbaId] for every player: what proxy.ts needs to send a wrong-case or old URL
// to its canonical slug (see app/data/player-slug-index.json/route.ts).
export async function getPlayerSlugRoutingIndex(): Promise<[string, number | null][]> {
  return (await getRoutingSlugIndex()).map((player) => [player.name, player.nbaId]);
}
