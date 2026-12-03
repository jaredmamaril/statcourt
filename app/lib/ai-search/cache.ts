import "server-only";

import { createHash } from "crypto";
import { AI_SEARCH_MODEL, AI_SEARCH_PROMPT_VERSION, type AiSearchResultItem } from "./search";

// 24h cache of validated answers, keyed by the normalized query, model and prompt
// version, in the same Upstash Redis the rate limiter uses. Best-effort: without Redis
// or on a Redis error, searches just aren't cached.

export const AI_SEARCH_CACHE_SECONDS = 24 * 60 * 60;

type CachedAnswer = { results: AiSearchResultItem[] };

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

// Bump when the same query would get different results without a prompt or tool
// change, e.g. a rating formula the tools rank by (d2: the shooting rating; d3: career
// legacy and star power recomputed for the issue #43 rookies, null legacy unranked).
export const AI_SEARCH_DATA_VERSION = "d3";

export function getAiSearchCacheKey(normalizedQuery: string) {
  const hash = createHash("sha256")
    .update(`${AI_SEARCH_MODEL}\n${AI_SEARCH_PROMPT_VERSION}\n${AI_SEARCH_DATA_VERSION}\n${normalizedQuery}`)
    .digest("hex");

  return `statcourt:ai-search:${AI_SEARCH_PROMPT_VERSION}:${AI_SEARCH_DATA_VERSION}:${hash}`;
}

async function redis(command: (string | number)[]) {
  const config = getRedisConfig();

  if (!config) return null;

  const response = await fetch(`${config.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify([command]),
    cache: "no-store",
  });

  if (!response.ok) throw new Error(`Redis request failed: ${response.status}`);

  const [result] = (await response.json()) as { result?: unknown; error?: string }[];

  if (result?.error) throw new Error("Redis command failed");

  return result?.result ?? null;
}

function isCachedAnswer(value: unknown): value is CachedAnswer {
  return (
    Boolean(value) &&
    Array.isArray((value as CachedAnswer).results) &&
    (value as CachedAnswer).results.every(
      (item) =>
        typeof item?.slug === "string" &&
        typeof item?.name === "string" &&
        typeof item?.reason === "string",
    )
  );
}

// Kill switch: the Redis key ai-search:enabled set to "false" turns AI search off on
// the next request, no deploy needed (see AGENTS.md for the command). Unset or any other
// value means on. If Redis is configured but can't be read, search is off: the daily cap
// and cache would otherwise fall back to per-instance memory. Without Redis (local dev)
// it's on.
export const AI_SEARCH_ENABLED_KEY = "ai-search:enabled";

export async function isAiSearchEnabled() {
  if (!getRedisConfig()) return true;

  try {
    const value = await redis(["GET", AI_SEARCH_ENABLED_KEY]);

    return String(value ?? "").trim().toLowerCase() !== "false";
  } catch {
    return false;
  }
}

export async function getCachedAiSearch(normalizedQuery: string) {
  try {
    const raw = await redis(["GET", getAiSearchCacheKey(normalizedQuery)]);

    if (typeof raw !== "string") return null;

    const parsed: unknown = JSON.parse(raw);

    return isCachedAnswer(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function setCachedAiSearch(normalizedQuery: string, results: AiSearchResultItem[]) {
  try {
    await redis([
      "SET",
      getAiSearchCacheKey(normalizedQuery),
      JSON.stringify({ results } satisfies CachedAnswer),
      "EX",
      AI_SEARCH_CACHE_SECONDS,
    ]);
  } catch {
    // Not cached this time.
  }
}
