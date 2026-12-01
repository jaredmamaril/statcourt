import Link from "next/link";

// AI search results (phase 2 wires this into the UI). Everything the model wrote, the
// reasons, and the echoed query are rendered as plain React text only: never
// dangerouslySetInnerHTML, never markdown. Stats come from StatCourt data on the
// player pages, not from the model.

export const AI_SEARCH_RESULTS_LABEL = "AI-picked · stats from StatCourt data";

export type AiSearchResultsProps = {
  query: string;
  results: { slug: string; name: string; reason: string }[];
  message: string | null;
};

export function AiSearchResults({ query, results, message }: AiSearchResultsProps) {
  return (
    <section aria-label={`AI search results for ${query}`} className="grid gap-2">
      <p className="font-michroma text-[10px] uppercase text-white/50">{AI_SEARCH_RESULTS_LABEL}</p>

      {message && <p className="text-sm text-white/80">{message}</p>}

      {results.length > 0 && (
        <ol className="grid gap-1.5">
          {results.map((result) => (
            <li key={result.slug} className="rounded-md border border-white/10 bg-black/25 p-2">
              <Link
                href={`/players/${encodeURIComponent(result.slug)}`}
                className="font-michroma text-xs text-[var(--court-accent)] hover:underline"
              >
                {result.name}
              </Link>
              <p className="mt-1 text-xs text-white/70">{result.reason}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
