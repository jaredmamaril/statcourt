import Link from "next/link";
import type { Player } from "../court-data";
import { getPlayerRating } from "../player-ratings";
import { createPlayerHrefResolver, findPlayerBySlug } from "../../lib/player-slug";
import { formatStat, getStatsByMode } from "../../lib/player-stats";

// Ask StatCourt results: compact cards for the panel. Each card is built from StatCourt's own player data (name,
// team, position, rating, stats); the model only chose the player and wrote the reason.
// Everything the model wrote, and the echoed query, is rendered as plain React text:
// never dangerouslySetInnerHTML, never markdown.

export const AI_SEARCH_RESULTS_LABEL = "AI-picked · stats from StatCourt data";

export type AiSearchResultItem = { slug: string; name: string; reason: string };

export type AiSearchResultsProps = {
  query: string;
  results: AiSearchResultItem[];
  // The app's player list; until it loads, cards show the name and reason only.
  players: readonly Player[] | null;
  onResultClick?: (rank: number, slug: string) => void;
};

const STATS = [
  ["PPG", "ppg"],
  ["RPG", "rpg"],
  ["APG", "apg"],
  ["FG%", "fgPercent"],
] as const;

export function AiSearchResults({ query, results, players, onResultClick }: AiSearchResultsProps) {
  const toHref = players ? createPlayerHrefResolver(players) : null;

  return (
    <section aria-label={`AI search results for ${query}`} className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="font-michroma text-[9px] text-white/60 lg:text-[11px]">
          Results for <span className="text-white/90">“{query}”</span>
        </p>
        <p className="font-michroma text-[8px] uppercase tracking-wide text-[var(--court-accent)] lg:text-[9px]">
          {AI_SEARCH_RESULTS_LABEL}
        </p>
      </div>
      {/* Reasons may mention one season; the cards always show the career line. */}
      <p className="-mt-1 font-michroma text-[8px] text-white/45 lg:text-[9px]">Card stats are career averages.</p>

      <ol className="grid gap-2">
        {results.map((result, index) => {
          const player = players ? findPlayerBySlug(players, result.slug) : undefined;
          const stats = player ? getStatsByMode(player, "career") : null;
          const href = player && toHref ? toHref(player) : `/players/${encodeURIComponent(result.slug)}`;

          return (
            <li
              key={result.slug}
              className="rounded-md border border-white/10 bg-[color:color-mix(in_srgb,var(--court-panel)_88%,black)] p-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={href}
                    onClick={() => onResultClick?.(index + 1, result.slug)}
                    className="font-michroma text-[11px] text-white transition hover:text-[var(--court-accent)] lg:text-sm"
                  >
                    <span className="mr-1.5 text-white/40">{index + 1}.</span>
                    {player?.name ?? result.name}
                  </Link>
                  {player && (
                    <p className="mt-0.5 font-michroma text-[8px] uppercase text-white/45 lg:text-[9px]">
                      {player.team} · {player.position}
                    </p>
                  )}
                </div>
                {player && (
                  <p className="shrink-0 text-right font-michroma text-[8px] uppercase text-white/45 lg:text-[9px]">
                    OVR
                    <span className="block text-sm text-[var(--court-accent)] lg:text-base">
                      {getPlayerRating(player, "careerOverall").toFixed(1)}
                    </span>
                  </p>
                )}
              </div>

              {stats && (
                <dl className="mt-1.5 grid grid-cols-4 gap-1 text-center">
                  {STATS.map(([label, key]) => (
                    <div key={key} className="rounded border border-white/10 bg-black/25 px-1 py-1">
                      <dt className="font-michroma text-[7px] uppercase text-white/40 lg:text-[8px]">{label}</dt>
                      <dd className="font-michroma text-[10px] text-white/90 lg:text-xs">{formatStat(stats[key])}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {result.reason && (
                <p className="mt-1.5 text-[11px] leading-snug text-white/70">{result.reason}</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
