"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Player } from "../court-data";
import {
  track,
  type AiSearchAnalyticsOutcome,
  type AiSearchSurface,
} from "../../lib/analytics";
import { getCachedApiPlayers } from "../../lib/player-api-cache";
import { AiSearchResults, type AiSearchResultItem } from "./ai-search-results";
import type { AskPanelRequest } from "./ask-panel-context";

// "Ask StatCourt": natural-language player search (POST /api/ai-search), shown in the
// Ask StatCourt panel. One question at a time, no conversation memory. The model only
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
  // The latest open of the panel: which ✦ opened it, and any text handed over.
  request: AskPanelRequest | null;
  isOpen: boolean;
  onResultNavigate?: () => void;
};

export function AskStatCourt({ request, isOpen, onResultNavigate }: AskStatCourtProps) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const [players, setPlayers] = useState<readonly Player[] | null>(null);
  const [seenRequestId, setSeenRequestId] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const surface: AiSearchSurface = request?.entry ?? "header";

  // Each open may hand over text from the /players search bar (it's not submitted).
  if (request && request.id !== seenRequestId) {
    setSeenRequestId(request.id);
    if (request.query) setQuery(request.query.slice(0, AI_SEARCH_MAX_LENGTH));
  }

  useEffect(() => () => controllerRef.current?.abort(), []);

  // Focus the input on every open.
  useEffect(() => {
    if (!isOpen) return;

    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());

    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, request?.id]);

  async function search(text: string) {
    const trimmed = text.trim().slice(0, AI_SEARCH_MAX_LENGTH);

    if (!trimmed || state.status === "loading") return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const started = startTimer();

    setState({ status: "loading", query: trimmed });
    // The Ask button and chips turn disabled while loading; keep focus in the panel.
    inputRef.current?.focus();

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

    if (results.length > 0 && !players) {
      getCachedApiPlayers()
        .then((list) => setPlayers(list))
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
    <div className="grid gap-3 text-left">
      <p className="font-michroma text-[9px] leading-relaxed text-white/55 lg:text-[10px]">
        Ask a question about NBA players. Each answer is a fresh search; earlier questions
        aren&apos;t remembered.
      </p>

      <form role="search" onSubmit={onSubmit} className="flex gap-2">
        <label htmlFor="ask-statcourt-input" className="sr-only">
          Ask StatCourt about NBA players
        </label>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            id="ask-statcourt-input"
            type="search"
            value={query}
            maxLength={AI_SEARCH_MAX_LENGTH}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ask about NBA players…"
            aria-describedby="ask-statcourt-count"
            className="w-full rounded-md border border-[rgb(var(--court-accent-rgb)/0.35)] bg-[color:color-mix(in_srgb,var(--court-panel)_90%,black)] py-2.5 pr-16 pl-3 font-michroma [&::-webkit-search-cancel-button]:appearance-none text-[11px] text-white/90 outline-none transition placeholder:text-white/35 focus:border-[rgb(var(--court-accent-rgb)/0.8)] lg:text-xs"
          />
          <span
            id="ask-statcourt-count"
            className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-michroma text-[8px] text-white/35 lg:text-[9px]"
          >
            {query.length}/{AI_SEARCH_MAX_LENGTH}
          </span>
        </div>
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="min-h-11 shrink-0 cursor-pointer rounded-md border border-[rgb(var(--court-accent-rgb)/0.6)] bg-[rgb(var(--court-accent-rgb)/0.2)] px-4 font-michroma text-[10px] uppercase text-white transition hover:bg-[rgb(var(--court-accent-rgb)/0.3)] disabled:cursor-not-allowed disabled:opacity-50 lg:text-xs"
        >
          Ask
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5" aria-label="Example searches" role="group">
        {AI_SEARCH_EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={isLoading}
            onClick={() => runExample(example)}
            className="min-h-8 cursor-pointer rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-michroma text-[8px] text-white/70 transition hover:border-[rgb(var(--court-accent-rgb)/0.5)] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 lg:text-[9px]"
          >
            {example}
          </button>
        ))}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {statusText}
      </p>

      {state.status === "loading" && (
        <div aria-hidden="true" className="grid gap-2" data-testid="ai-search-loading">
          <p className="font-michroma text-[9px] text-white/60 lg:text-[10px]">Searching players…</p>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-20 rounded-md border border-white/10 bg-white/5 motion-safe:animate-pulse" />
          ))}
        </div>
      )}

      {state.status === "done" && (
        <div className="grid gap-2">
          {state.message && (
            <p className="rounded-md border border-white/10 bg-black/25 px-3 py-2 font-michroma text-[10px] text-white/80 lg:text-[11px]">
              {state.message}
            </p>
          )}
          {state.results.length > 0 && (
            <AiSearchResults
              query={state.query}
              results={state.results}
              players={players}
              onResultClick={(rank, slug) => {
                track("ai_search_result_clicked", { surface, rank, slug });
                onResultNavigate?.();
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
