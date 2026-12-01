import { aiSearchData } from "@/app/lib/ai-search/data";
import {
  getCachedAiSearch,
  isAiSearchEnabled,
  setCachedAiSearch,
} from "@/app/lib/ai-search/cache";
import { getAiSearchClient } from "@/app/lib/ai-search/client";
import {
  AI_SEARCH_DAILY_CAP,
  cleanQuery,
  DISABLED_MESSAGE,
  FALLBACK_MESSAGE,
  MAX_QUERY_LENGTH,
  normalizeQuery,
  RESTING_MESSAGE,
  runAiSearch,
  type AiSearchResultItem,
} from "@/app/lib/ai-search/search";
import {
  checkRateLimit,
  createGlobalDailyRateLimitRule,
  createIpRateLimitRules,
  createRateLimitResponse,
} from "@/app/lib/rate-limit";
import { validateRequestOrigin } from "@/app/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2_000;

const NO_STORE = { "Cache-Control": "no-store" };

// What happened, for the UI and analytics (the message says it in words).
type AiSearchResponseOutcome = "ok" | "refused" | "fallback" | "resting" | "disabled";

type AiSearchResponse = {
  outcome: AiSearchResponseOutcome;
  query: string;
  results: AiSearchResultItem[];
  message: string | null;
  cached: boolean;
};

function respond(body: AiSearchResponse, status = 200, headers?: Headers) {
  const responseHeaders = new Headers(headers);

  responseHeaders.set("Cache-Control", "no-store");

  return Response.json(body, { status, headers: responseHeaders });
}

// Outcome, rounds, tokens and latency only: never the query text or the answer.
function logSearch(fields: Record<string, string | number | boolean | null>) {
  console.info(JSON.stringify({ event: "ai_search", ...fields }));
}

async function readQuery(request: Request) {
  const text = await request.text();

  if (text.length > MAX_BODY_BYTES) return null;

  try {
    const body: unknown = JSON.parse(text);

    return cleanQuery((body as { query?: unknown })?.query);
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!validateRequestOrigin(request)) {
    return Response.json({ error: "Invalid request origin." }, { status: 403, headers: NO_STORE });
  }

  // Kill switch, checked on every request (see isAiSearchEnabled).
  if (!(await isAiSearchEnabled())) {
    logSearch({ outcome: "disabled" });

    return respond({ outcome: "disabled", query: "", results: [], message: DISABLED_MESSAGE, cached: false }, 503);
  }

  // Per IP, counted before the cache: cached answers count too.
  const ipLimit = await checkRateLimit(
    createIpRateLimitRules(request, "ai-search", { perMinute: 10, perDay: 50 }),
  );

  if (!ipLimit.allowed) {
    return createRateLimitResponse(ipLimit, {
      request,
      route: "/api/ai-search",
      action: "ai_search",
    });
  }

  const query = await readQuery(request);

  if (!query) {
    return Response.json(
      { error: `Search must be 1-${MAX_QUERY_LENGTH} characters.` },
      { status: 400, headers: NO_STORE },
    );
  }

  const normalized = normalizeQuery(query);
  const cached = await getCachedAiSearch(normalized);

  if (cached) {
    logSearch({ outcome: "cache_hit" });

    return respond({ outcome: "ok", query, results: cached.results, message: null, cached: true });
  }

  // Site-wide daily cap on model calls (cache hits don't use it).
  const globalLimit = await checkRateLimit([
    createGlobalDailyRateLimitRule("ai-search", AI_SEARCH_DAILY_CAP),
  ]);

  if (!globalLimit.allowed) {
    logSearch({ outcome: "daily_cap" });

    return respond({ outcome: "resting", query, results: [], message: RESTING_MESSAGE, cached: false }, 429, globalLimit.headers);
  }

  const client = getAiSearchClient();

  if (!client) {
    logSearch({ outcome: "fallback", reasonCode: "not_configured" });

    return respond({ outcome: "fallback", query, results: [], message: FALLBACK_MESSAGE, cached: false }, 503);
  }

  const started = Date.now();
  const result = await runAiSearch(query, { client, data: aiSearchData });

  logSearch({
    outcome: result.outcome,
    reasonCode: result.reasonCode,
    results: result.results.length,
    dropped: result.droppedResults,
    reasonsDropped: result.droppedReasons,
    toolRounds: result.toolRounds,
    path: result.path,
    modelCalls: result.usage.modelCalls,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    latencyMs: Date.now() - started,
  });

  // Only fully validated answers with players are cached; refusals and fallbacks never.
  if (result.cacheable) await setCachedAiSearch(normalized, result.results);

  return respond(
    { outcome: result.outcome, query, results: result.results, message: result.message, cached: false },
    result.outcome === "fallback" ? 503 : 200,
  );
}
