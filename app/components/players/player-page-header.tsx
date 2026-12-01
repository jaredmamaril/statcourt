import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";

type PlayerPageHeaderProps = {
  playerSearch: string;
  onPlayerSearchChange: (value: string) => void;
  // Shown between the search field and the filters (Ask StatCourt).
  children?: ReactNode;
  // The ✦ inside the search field: hands the typed text to Ask StatCourt.
  onAskStatCourt?: () => void;
};

export function PlayerPageHeader({
  playerSearch,
  onPlayerSearchChange,
  children,
  onAskStatCourt,
}: PlayerPageHeaderProps) {
  return (
    <>
      <div className="mb-2 flex flex-col items-center justify-between gap-1">
        <h1 className="font-michroma text-lg font-bold tracking-wide text-[var(--court-accent)] sm:text-2xl">
          PICK A PLAYER
        </h1>

        <p className="max-w-sm text-center font-michroma text-[8px] leading-relaxed text-white/40 sm:max-w-xl sm:text-xs">
          Browse player cards, filter by team or position, view archetypes, and
          send players to the comparison court.
        </p>

        <label htmlFor="players-page-search" className="sr-only">
          Search players
        </label>
        <div className="relative mt-1 w-full max-w-65 sm:w-64 sm:max-w-none">
          <input
            id="players-page-search"
            type="search"
            value={playerSearch}
            onChange={(e) => onPlayerSearchChange(e.target.value)}
            placeholder="Search player..."
            className={`w-full rounded-md border border-[rgb(var(--court-accent-rgb)/0.35)] bg-[color:color-mix(in_srgb,var(--court-panel)_90%,black)] py-1.5 text-center font-michroma text-[10px] text-white/80 outline-none transition placeholder:text-white/40 focus:border-[rgb(var(--court-accent-rgb)/0.8)] focus:bg-[color:color-mix(in_srgb,var(--court-panel-alt)_94%,black)] sm:text-sm ${onAskStatCourt ? "px-9" : "px-3 sm:px-4"}`}
          />
          {onAskStatCourt && (
            <button
              type="button"
              onClick={onAskStatCourt}
              aria-label="Ask StatCourt instead"
              title="Ask StatCourt instead"
              className="absolute top-1/2 right-0.5 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--court-accent)] transition hover:bg-[rgb(var(--court-accent-rgb)/0.15)] hover:text-white"
            >
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {children}

      <div className="flex items-center justify-center">
        <p className="mb-1 font-michroma text-[11px] font-medium tracking-wider text-white/80 sm:text-sm">
          Filters
        </p>
      </div>
    </>
  );
}
