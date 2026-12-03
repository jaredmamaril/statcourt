import {
  getTeamColor,
  getReadableTeamColor,
  type Player,
  type SortValue,
} from "../../court-data";
import { getPlayerHeadshot } from "../../player-images";
import { getPlayerRating, hasCareerLegacy } from "../../player-ratings";
import type { PlayerRatingCategory } from "../../player-ratings";
import PlayerImage from "../../player-image";
import {
  getStatModeForRating,
  getStatsByMode,
  UNTRACKED_STAT,
  UNTRACKED_STAT_LABEL,
} from "../../../lib/player-stats";

type PlayerListRowProps = {
  player: Player;
  isSelected: boolean;
  isFavorite: boolean;
  selectedSkill: PlayerRatingCategory;
  sortBy: SortValue;
  onToggleFavorite: (playerName: string) => void;
  onSelectPlayer: (playerName: string) => void;
};

export function PlayerListRow({
  player,
  isSelected,
  isFavorite,
  selectedSkill,
  sortBy,
  onToggleFavorite,
  onSelectPlayer,
}: PlayerListRowProps) {
  const teamColor = getTeamColor(player.team);
  const readableTeamColor = getReadableTeamColor(player.team);
  const selectedRating = getPlayerRating(player, selectedSkill);
  const selectedRatingText =
    selectedSkill === "careerLegacy" && !hasCareerLegacy(player)
      ? "—"
      : selectedRating.toFixed(1);
  const selectedRatingLabel =
    selectedSkill === "careerOverall"
      ? "Career OVR"
      : selectedSkill === "peakOverall"
        ? "Peak OVR"
        : selectedSkill === "currentOverall"
          ? "Latest OVR"
          : selectedSkill === "starPower"
            ? "Star"
            : selectedSkill === "careerLegacy"
              ? "Legacy"
              : selectedSkill === "defense"
                ? "Defense"
                : "Rating";
  const activeStats = getStatsByMode(player, getStatModeForRating(selectedSkill));
  const statSortKey =
    sortBy && sortBy !== "first-name" && sortBy !== "last-name" ? sortBy : null;
  const selectedStatValue = statSortKey ? activeStats[statSortKey] : null;
  const isPercentSort =
    sortBy === "fgPercent" ||
    sortBy === "threePercent" ||
    sortBy === "ftPercent";

  return (
    <div
      key={player.id}
      className={`flex w-full items-stretch rounded-md border text-left font-michroma text-[10px] transition-all duration-200 sm:text-xs ${
        isSelected
          ? "border-[rgb(var(--court-accent-rgb)/0.85)] bg-[color:color-mix(in_srgb,var(--court-accent)_34%,var(--court-panel-alt))] text-[var(--court-accent)]"
          : "border-white/15 bg-[color:color-mix(in_srgb,var(--court-panel)_88%,black)] text-white/90 hover:border-[rgb(var(--court-accent-rgb)/0.75)] hover:bg-[color:color-mix(in_srgb,var(--court-panel-alt)_96%,black)]"
      }`}
    >
      <button
        type="button"
        onClick={() => onToggleFavorite(player.name)}
        aria-pressed={isFavorite}
        aria-label={
          isFavorite
            ? `Remove ${player.name} from favorites`
            : `Add ${player.name} to favorites`
        }
        className={`shrink-0 cursor-pointer px-1 py-1 text-xs transition-colors duration-200 sm:px-1.5 sm:text-sm ${
          isFavorite
            ? "text-[var(--court-accent)]"
            : "text-white/20 hover:text-[rgb(var(--court-accent-rgb)/0.6)]"
        }`}
      >
        {isFavorite ? "★" : "☆"}
      </button>

      <button
        type="button"
        onClick={() => onSelectPlayer(player.name)}
        className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-left font-michroma text-[10px] sm:gap-3 sm:py-2 sm:text-xs"
      >
        <PlayerImage
          src={getPlayerHeadshot(player)}
          alt={player.name}
          width={96}
          height={96}
          className="h-9 w-9 shrink-0 rounded-full object-cover sm:h-11 sm:w-11"
        />

        <span className="min-w-0 flex-1">
          <span className="block truncate">{player.name}</span>

          <span className="mt-1 flex items-center gap-0.5 sm:gap-1.5">
            <span
              className="rounded border border-white/10 bg-white/5 px-1 py-0.5 text-[6.5px] text-white/80 sm:px-1.5 sm:text-[8px]"
              style={{
                backgroundColor: teamColor,
                borderColor: teamColor,
              }}
            >
              {player.team}
            </span>

            <span className="rounded border border-white/10 bg-white/5 px-1 py-0.5 text-[6.5px] text-white/60 sm:px-1.5 sm:text-[8px]">
              {player.position}
            </span>

            <span className="rounded border border-white/10 bg-white/5 px-1 py-0.5 text-[6.5px] text-white/60 sm:px-1.5 sm:text-[8px]">
              #{player.jerseyNumber}
            </span>

            {statSortKey && (
              <span className="shrink-0 rounded border border-[rgb(var(--court-accent-rgb)/0.3)] bg-[rgb(var(--court-accent-rgb)/0.1)] px-1.5 py-0.5 text-[10px] text-[var(--court-accent)]">
                {selectedStatValue === null ? (
                  <>
                    <span aria-hidden="true">{UNTRACKED_STAT}</span>
                    <span className="sr-only">{UNTRACKED_STAT_LABEL}</span>
                  </>
                ) : (
                  <>
                    {selectedStatValue}
                    {isPercentSort ? "%" : ""}
                  </>
                )}
              </span>
            )}
          </span>
        </span>

        <span className="ml-auto flex w-18 shrink-0 flex-col items-end justify-center pr-1 text-right sm:w-20 sm:pr-0">
          <span
            className="block font-michroma text-[12px] leading-none sm:text-[13px]"
            style={{
              color: readableTeamColor,
              textShadow: `0 0 10px ${teamColor}88`,
            }}
          >
            {selectedRatingText}
          </span>

          <span className="mt-0.5 block font-michroma text-[6px] uppercase leading-none text-white/35 sm:mt-1 sm:text-[7px]">
            {selectedRatingLabel}
          </span>
        </span>
      </button>
    </div>
  );
}
