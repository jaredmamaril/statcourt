"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Player } from "../court-data";
import {
  track,
  type AiSearchAnalyticsOutcome,
  type AiSearchSurface,
} from "../../lib/analytics";
import { getCachedApiPlayers } from "../../lib/player-api-cache";
import { AiSearchResults, type AiSearchResultItem } from "./ai-search-results";
import {
  ASK_STATCOURT_FOCUS_EVENT,
  ASK_STATCOURT_HASH,
  prefersReducedMotion,
  type AskFocusDetail,
} from "./open-ask";

// "Ask StatCourt": natural-language player search (POST /api/ai-search). The model only
// picks players; cards render stats from StatCourt data. Analytics never carry the
// search text.

export const AI_SEARCH_MAX_LENGTH = 200;
export const AI_SEARCH_EXAMPLES = [
  "best rebounding guards since 2010",
  "centers who can shoot threes",
  "players similar to Stephen Curry",
];
const NETWORK_MESSAGE = "Search is unavailable right now. Try the filters instead.";

type SearchState =
  | { status: "idle" }
  | { status: "loading"; query: string }
  | { status: "done"; query: string; results: AiSearchResultItem[]; message: string | null };

type ApiBody = {
  outcome?: "ok" | "refused" | "fallback" | "resting" | "disabled";
  results?: AiSearchResultItem[];
  message?: string | null;
  cached?: boolean;
  error?: string;
};

// Elapsed milliseconds since a mark (kept outside the component: timing isn't render).
function elapsedSince(mark: number) {
  return performance.now() - mark;
}

function startTimer() {
  return performance.now();
}

function latencyBucket(ms: number) {
  if (ms < 2000) return "<2s" as const;
  if (ms < 5000) return "2-5s" as const;
  if (ms < 10_000) return "5-10s" as const;
  return ">10s" as const;
}

function toOutcome(status: number, body: ApiBody): AiSearchAnalyticsOutcome {
  if (body.outcome === "ok") return body.results?.length ? "ok" : "no_results";
  if (body.outcome) return body.outcome;
  if (status === 429) return "rate_limited";
  if (status === 400) return "invalid";

  return "fallback";
}

export type AskStatCourtProps = {
  surface: AiSearchSurface;
  // The page's player list, if it has one; otherwise it's loaded when results arrive.
  players?: readonly Player[] | null;
  // The box that the header and search-bar entries open (one per page).
  focusTarget?: boolean;
};

export function AskStatCourt({ surface, players = null, focusTarget = false }: AskStatCourtProps) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const [loadedPlayers, setLoadedPlayers] = useState<readonly Player[] | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cardPlayers = players && players.length > 0 ? players : loadedPlayers;

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    if (!focusTarget) return;

    function focusBox() {
      const input = inputRef.current;

      if (!input) return;

      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }

    function onFocusRequest(event: Event) {
      const { query: text } = (event as CustomEvent<AskFocusDetail>).detail ?? {};

      if (typeof text === "string" && text.trim()) setQuery(text.slice(0, AI_SEARCH_MAX_LENGTH));
      focusBox();
    }

    // Arrived from an entry on another page (/players#ask): focus once the page settles.
    let frame = 0;

    if (window.location.hash === `#${ASK_STATCOURT_HASH}`) frame = window.requestAnimationFrame(focusBox);

    window.addEventListener(ASK_STATCOURT_FOCUS_EVENT, onFocusRequest);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener(ASK_STATCOURT_FOCUS_EVENT, onFocusRequest);
    };
  }, [focusTarget]);

  async function search(text: string) {
    const trimmed = text.trim().slice(0, AI_SEARCH_MAX_LENGTH);

    if (!trimmed || state.status === "loading") return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const started = startTimer();

    setState({ status: "loading", query: trimmed });

    let body: ApiBody = {};
    let status = 0;

    try {
      const response = await fetch("/api/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
        signal: controller.signal,
      });

      status = response.status;
      body = (await response.json().catch(() => ({}))) as ApiBody;
    } catch {
      if (controller.signal.aborted) return;
    }

    const results = Array.isArray(body.results) ? body.results : [];
    const outcome = status === 0 ? "network_error" : toOutcome(status, body);

    setState({
      status: "done",
      query: trimmed,
      results,
      message: status === 0 ? NETWORK_MESSAGE : (body.message ?? body.error ?? (results.length ? null : NETWORK_MESSAGE)),
    });

    track("ai_search_submitted", {
      surface,
      outcome,
      result_count: results.length,
      cached: Boolean(body.cached),
      latency_bucket: latencyBucket(elapsedSince(started)),
    });

    if (results.length > 0 && !(players && players.length > 0) && !loadedPlayers) {
      getCachedApiPlayers()
        .then((list) => setLoadedPlayers(list))
        .catch(() => {
          // Cards keep the name and reason without stats.
        });
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(query);
  }

  function runExample(example: string) {
    setQuery(example);
    void search(example);
  }

  const isLoading = state.status === "loading";
  const statusText =
    state.status === "loading"
      ? "Searching players…"
      : state.status === "done"
        ? state.message ?? `${state.results.length} players found.`
        : "";

  return (
    <section
      id={focusTarget ? ASK_STATCOURT_HASH : undefined}
      aria-labelledby={`ask-statcourt-${surface}`}
      className="w-full scroll-mt-16 rounded-lg border border-[rgb(var(--court-accent-rgb)/0.3)] bg-[color:color-mix(in_srgb,var(--court-panel)_85%,transparent)] p-3 text-left sm:p-4"
    >
      <h2
        id={`ask-statcourt-${surface}`}
        className="flex items-center gap-1.5 font-michroma text-[11px] uppercase tracking-wide text-[var(--court-accent)] sm:text-sm"
      >
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        Ask StatCourt
      </h2>

      <form role="search" onSubmit={onSubmit} className="mt-2 flex gap-2">
        <label htmlFor={`ask-statcourt-input-${surface}`} className="sr-only">
          Ask StatCourt about NBA players
        </label>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            id={`ask-statcourt-input-${surface}`}
            type="search"
            value={query}
            maxLength={AI_SEARCH_MAX_LENGTH}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ask about NBA players…"
            aria-describedby={`ask-statcourt-count-${surface}`}
            className="w-full rounded-md border border-[rgb(var(--court-accent-rgb)/0.35)] bg-[color:color-mix(in_srgb,var(--court-panel)_90%,black)] py-2 pr-14 pl-3 font-michroma text-[11px] text-white/90 outline-none transition placeholder:text-white/35 focus:border-[rgb(var(--court-accent-rgb)/0.8)] sm:text-sm"
          />
          <span
            id={`ask-statcourt-count-${surface}`}
            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-michroma text-[8px] text-white/35 sm:text-[9px]"
          >
            {query.length}/{AI_SEARCH_MAX_LENGTH}
          </span>
        </div>
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="shrink-0 cursor-pointer rounded-md border border-[rgb(var(--court-accent-rgb)/0.6)] bg-[rgb(var(--court-accent-rgb)/0.2)] px-4 font-michroma text-[10px] uppercase text-white transition hover:bg-[rgb(var(--court-accent-rgb)/0.3)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-xs"
        >
          Ask
        </button>
      </form>

      <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Example searches" role="group">
        {AI_SEARCH_EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={isLoading}
            onClick={() => runExample(example)}
            className="cursor-pointer rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-michroma text-[8px] text-white/70 transition hover:border-[rgb(var(--court-accent-rgb)/0.5)] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:text-[10px]"
          >
            {example}
          </button>
        ))}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {statusText}
      </p>

      {state.status === "loading" && (
        <div aria-hidden="true" className="mt-3 grid gap-2 sm:grid-cols-2" data-testid="ai-search-loading">
          <p className="font-michroma text-[9px] text-white/60 sm:col-span-2 sm:text-[11px]">Searching players…</p>
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="h-24 rounded-md border border-white/10 bg-white/5 motion-safe:animate-pulse"
            />
          ))}
        </div>
      )}

      {state.status === "done" && (
        <div className="mt-3 grid gap-2">
          {state.message && (
            <p className="rounded-md border border-white/10 bg-black/25 px-3 py-2 font-michroma text-[10px] text-white/80 sm:text-xs">
              {state.message}
            </p>
          )}
          {state.results.length > 0 && (
            <AiSearchResults
              query={state.query}
              results={state.results}
              players={cardPlayers}
              onResultClick={(rank, slug) => track("ai_search_result_clicked", { surface, rank, slug })}
            />
          )}
        </div>
      )}
    </section>
  );
}
