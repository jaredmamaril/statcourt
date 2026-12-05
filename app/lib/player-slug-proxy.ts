import { NextResponse, type NextRequest } from "next/server";
import {
  getDuplicatePlayerSlugs,
  matchPlayerSlug,
  type PlayerSlugSource,
} from "./player-slug";

// Player URLs that aren't a prerendered page, handled in proxy.ts before anything
// renders. Every /players/{slug} page is prerendered at build and any other slug is the
// static 404 (dynamicParams = false), so the page itself can no longer redirect:
// - Wrong-case and old URLs (encoded names, an ID suffix on a unique name) get a 308 to
//   the canonical slug, with the full query string (utm_*, mode, everything).
// - Shared stat-mode links, /players/{slug}?mode={mode}, are rewritten to their own
//   page, /players/{slug}/mode/{mode}, only for known players. Mode pages are rendered
//   on first visit (ISR), so an unknown slug gets the static 404 instead: random URLs
//   can't cause renders or ISR writes.
// The players come from /data/player-slug-index.json, a static file from the same
// build, loaded once per proxy instance.

export const PLAYER_SLUG_INDEX_PATH = "/data/player-slug-index.json";

// The same modes as STAT_MODES in app/lib/share.ts (not imported, to keep analytics out
// of the proxy; a test keeps them equal).
export const LINK_MODES = ["career", "peak", "current"] as const;

// Never a slug (slugs don't start with a dash) and not prerendered: the static 404.
export const NOT_FOUND_PATH = "/players/-";

// Sent on to the slug index so a protected preview deployment (Vercel Authentication or
// a protection bypass) answers like it answers the visitor.
const FORWARDED_HEADERS = ["cookie", "x-vercel-protection-bypass", "x-vercel-set-bypass-cookie"];

type SlugIndex = {
  players: PlayerSlugSource[];
  duplicateSlugs: ReadonlySet<string>;
};

async function fetchSlugIndex(request: NextRequest, fetchIndex: typeof fetch): Promise<SlugIndex> {
  const headers = new Headers();

  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);

    if (value) headers.set(name, value);
  }

  const response = await fetchIndex(new URL(PLAYER_SLUG_INDEX_PATH, request.url), { headers });

  if (!response.ok) throw new Error(`Player slug index: HTTP ${response.status}`);

  const rows = (await response.json()) as [string, number | null][];
  const players = rows.map(([name, nbaId]) => ({ name, nbaId }));

  return { players, duplicateSlugs: getDuplicatePlayerSlugs(players) };
}

function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
}

// A handler with its own copy of the slug index (one per proxy instance; tests make
// their own). A failed load isn't kept, so the next request tries again.
export function createPlayerSlugProxy(fetchIndex: typeof fetch = fetch) {
  let index: Promise<SlugIndex> | null = null;

  function loadIndex(request: NextRequest) {
    index ??= fetchSlugIndex(request, fetchIndex).catch((error: unknown) => {
      index = null;
      throw error;
    });

    return index;
  }

  return async function handlePlayerRequest(request: NextRequest) {
    const [, , slug, segment, mode, ...rest] = request.nextUrl.pathname.split("/");

    // /players/{slug}/mode/{mode} is only reached through the rewrite below (a proxy
    // rewrite doesn't run the proxy again), so a direct request is a 404.
    if (segment === "mode") return notFound(request);

    if (!slug || segment !== undefined || mode !== undefined || rest.length > 0) {
      return NextResponse.next();
    }

    let slugIndex: SlugIndex;

    try {
      slugIndex = await loadIndex(request);
    } catch (error) {
      console.error("Could not load the player slug index", error);

      // Canonical player pages still work; other slugs get the static 404.
      return NextResponse.next();
    }

    const match = matchPlayerSlug(slugIndex.players, slug, slugIndex.duplicateSlugs);

    if (match.status === "not-found") return notFound(request);

    if (slug !== match.canonicalSlug) {
      const target = new URL(`/players/${match.canonicalSlug}`, request.url);

      target.search = request.nextUrl.search;

      return NextResponse.redirect(target, 308);
    }

    const linkMode = request.nextUrl.searchParams.get("mode");

    if (linkMode && (LINK_MODES as readonly string[]).includes(linkMode)) {
      const target = new URL(`/players/${slug}/mode/${linkMode}`, request.url);

      target.search = request.nextUrl.search;

      return NextResponse.rewrite(target);
    }

    return NextResponse.next();
  };
}

export const handlePlayerRequest = createPlayerSlugProxy();
