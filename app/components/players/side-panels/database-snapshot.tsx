import { Info } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Position, PlayerInsightDisplay } from "../../court-data";

type ArchetypeDistributionItem = [
  string,
  {
    count: number;
    rarity: PlayerInsightDisplay["rarity"];
  },
];

type DatabaseSnapshotProps = {
  playersCount: number;
  positions: Position[];
  positionBreakdown: Record<Position, number>;
  topArchetypeDistribution: ArchetypeDistributionItem[];
  highestOverallName: string;
  highestOverallRating: number;
  mostVersatileName: string;
  bestShooterName: string;
  bestPlaymakerName: string;
  getRarityColor: (rarity: PlayerInsightDisplay["rarity"]) => string;
};

type SnapshotMetricLabelProps = {
  label: string;
  tooltip: string;
};

function SnapshotMetricLabel({ label, tooltip }: SnapshotMetricLabelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const tooltipId = useId();
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function closeTooltip(event: PointerEvent | KeyboardEvent) {
      if (!isOpen) return;

      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setIsOpen(false);
        return;
      }

      if (!(event.target instanceof Node)) return;
      if (tooltipRef.current?.contains(event.target)) return;

      setIsOpen(false);
    }

    document.addEventListener("pointerdown", closeTooltip);
    document.addEventListener("keydown", closeTooltip);

    return () => {
      document.removeEventListener("pointerdown", closeTooltip);
      document.removeEventListener("keydown", closeTooltip);
    };
  }, [isOpen]);

  return (
    <div
      ref={tooltipRef}
      className="group/metric relative inline-flex items-center justify-center gap-1"
    >
      <p className="text-[8px] tracking-wide text-white/25 transition group-hover/metric:text-white/50">
        {label}
      </p>

      <button
        type="button"
        aria-controls={tooltipId}
        aria-describedby={tooltipId}
        aria-expanded={isOpen}
        aria-label={`${label} info`}
        onClick={() => setIsOpen((current) => !current)}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-full text-[rgb(var(--court-accent-rgb)/0.45)] transition group-hover/metric:text-[var(--court-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--court-accent)]"
      >
        <Info aria-hidden="true" className="h-3 w-3 cursor-help" />
      </button>

      <div
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute left-1/2 top-full z-999 mt-1 w-52 -translate-x-1/2 rounded-md border border-white/15 bg-black/95 p-2 text-left text-[7px] leading-relaxed text-white/50 shadow-[0_0_18px_rgba(0,0,0,0.55)] transition-opacity duration-200 ${
          isOpen ? "opacity-100" : "opacity-0 group-hover/metric:opacity-100"
        }`}
      >
        {tooltip}
      </div>
    </div>
  );
}

export function DatabaseSnapshot({
  playersCount,
  positions,
  positionBreakdown,
  topArchetypeDistribution,
  highestOverallName,
  highestOverallRating,
  mostVersatileName,
  bestShooterName,
  bestPlaymakerName,
  getRarityColor,
}: DatabaseSnapshotProps) {
  const [isSnapshotInfoOpen, setIsSnapshotInfoOpen] = useState(false);
  const snapshotTooltipId = useId();
  const snapshotTooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function closeTooltip(event: PointerEvent | KeyboardEvent) {
      if (!isSnapshotInfoOpen) return;

      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setIsSnapshotInfoOpen(false);
        return;
      }

      if (!(event.target instanceof Node)) return;
      if (snapshotTooltipRef.current?.contains(event.target)) return;

      setIsSnapshotInfoOpen(false);
    }

    document.addEventListener("pointerdown", closeTooltip);
    document.addEventListener("keydown", closeTooltip);

    return () => {
      document.removeEventListener("pointerdown", closeTooltip);
      document.removeEventListener("keydown", closeTooltip);
    };
  }, [isSnapshotInfoOpen]);

  return (
    <div className="panel-reveal absolute -left-58 top-4 z-500 hidden w-64 font-michroma uppercase text-center xl:block">
      <div
        ref={snapshotTooltipRef}
        className="group/database relative inline-block"
      >
        <div className="flex items-center justify-center gap-1">
          <p className="text-[8px] tracking-wide text-white/25 transition group-hover/database:text-white/50">
          Database Snapshot
          </p>

          <button
            type="button"
            aria-controls={snapshotTooltipId}
            aria-describedby={snapshotTooltipId}
            aria-expanded={isSnapshotInfoOpen}
            aria-label="Database snapshot color legend"
            onClick={() => setIsSnapshotInfoOpen((current) => !current)}
            onFocus={() => setIsSnapshotInfoOpen(true)}
            onBlur={() => setIsSnapshotInfoOpen(false)}
            className="inline-flex min-h-9 min-w-9 cursor-help items-center justify-center rounded-full text-[rgb(var(--court-accent-rgb)/0.6)] transition group-hover/database:text-[var(--court-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--court-accent)]"
          >
            <Info aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div
          id={snapshotTooltipId}
          role="tooltip"
          className={`pointer-events-none absolute left-1/2 top-full z-999 mt-2 w-72 -translate-x-1/2 rounded-md border border-white/15 bg-black/95 p-3 text-left shadow-[0_0_24px_rgba(0,0,0,0.55)] transition-opacity duration-200 ${
            isSnapshotInfoOpen
              ? "opacity-100"
              : "opacity-0 group-hover/database:opacity-100"
          }`}
        >
          <p className="mb-2 text-[8px] uppercase tracking-wide text-white/45">
            Snapshot Colors
          </p>

          <div className="space-y-2 text-[8px] leading-relaxed">
            <p>
              <span className="text-[var(--court-accent)]">Players In Database</span>
              <span className="text-white/45"> - total players loaded.</span>
            </p>
            <p>
              <span className="text-[#EFBF04]">Highest OVR</span>
              <span className="text-white/45"> - best overall rating.</span>
            </p>
            <p>
              <span className="text-[#A855F7]">Most Versatile</span>
              <span className="text-white/45"> - best all-around profile.</span>
            </p>
            <p>
              <span className="text-[#22C55E]">Best Shooter</span>
              <span className="text-white/45">
                {" "}
                - best three-point shooter.
              </span>
            </p>
            <p>
              <span className="text-[#38BDF8]">Best Playmaker</span>
              <span className="text-white/45"> - highest assist creator.</span>
            </p>
          </div>
        </div>
      </div>

      <div className="mt-2 rounded-md border border-white/15 bg-[color:color-mix(in_srgb,var(--court-panel)_90%,black)] p-3">
        <div className="mb-1">
          <SnapshotMetricLabel
            label="Players In Database"
            tooltip="Total players currently loaded from the active player database."
          />
          <p className="text-lg text-[var(--court-accent)]">{playersCount}</p>
        </div>

        <div className="mb-2 border-t border-white/10 pt-3">
          <div className="mb-2">
            <SnapshotMetricLabel
              label="Position Breakdown"
              tooltip="Counts players by broad position group: guard, forward, or center."
            />
          </div>

          <div className="mx-auto grid max-w-32 grid-cols-3 gap-3 text-center">
            {positions.map((position) => (
              <div key={position}>
                <p className="text-[8px] text-[var(--court-accent)]">{position}</p>
                <p className="text-[10px] text-white/45">
                  {positionBreakdown[position]}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mb-4 border-t border-white/10 pt-3">
          <div className="mb-2">
            <SnapshotMetricLabel
              label="Featured Archetypes"
              tooltip="Featured meaningful archetype labels from the database."
            />
          </div>

          <div className="space-y-1">
            {topArchetypeDistribution.map(([archetype, data]) => {
              const rarityColor = getRarityColor(data.rarity);

              return (
                <div
                  key={archetype}
                  className="flex items-center justify-between gap-2 text-[8px]"
                >
                  <span className="truncate" style={{ color: rarityColor }}>
                    {archetype}
                  </span>

                  <span style={{ color: rarityColor }}>{data.count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mb-4">
          <SnapshotMetricLabel
            label="Highest OVR (Career)"
            tooltip="Highest career overall rating using the player rating formula."
          />
          <p className="text-[10px] text-[#EFBF04]/80">
            {highestOverallName} ({highestOverallRating.toFixed(1)})
          </p>
        </div>

        <div className="mb-4">
          <SnapshotMetricLabel
            label="Most Versatile"
            tooltip="Best all-around blend of scoring, rebounding, playmaking, shooting, and defense."
          />
          <p className="text-[10px] text-[#A855F7]/80">{mostVersatileName}</p>
        </div>

        <div className="mb-4">
          <SnapshotMetricLabel
            label="Best Shooter"
            tooltip="Number one in the career shooting rankings: three-point and free-throw accuracy plus three-point volume for the era, among players with a full career sample."
          />
          <p className="text-[10px] text-[#22C55E]/80">{bestShooterName}</p>
        </div>

        <div>
          <SnapshotMetricLabel
            label="Best Playmaker"
            tooltip="Highest career assist creation among players in the database."
          />
          <p className="text-[10px] text-[#38BDF8]/80">{bestPlaymakerName}</p>
        </div>
      </div>
    </div>
  );
}
