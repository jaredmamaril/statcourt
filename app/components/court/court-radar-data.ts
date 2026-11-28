import {
  normalizeStat,
  statMaxValues,
  type Player,
  type RadarStatRow,
  type StatMode,
} from "../court-data";
import { getStatsByMode, type ModeStats } from "../../lib/player-stats";

const RADAR_STATS = [
  { stat: "PPG", key: "ppg", max: statMaxValues.ppg },
  { stat: "RPG", key: "rpg", max: statMaxValues.rpg },
  { stat: "APG", key: "apg", max: statMaxValues.apg },
  { stat: "FG%", key: "fgPercent", max: statMaxValues.fgPercent },
  { stat: "3PT%", key: "threePercent", max: statMaxValues.threePercent },
  { stat: "FT%", key: "ftPercent", max: statMaxValues.ftPercent },
] as const satisfies readonly {
  stat: string;
  key: keyof ModeStats;
  max: number;
}[];

// An untracked stat draws as 0 on the radar and reads "—" in the tooltip.
export function getRadarData(
  leftPlayer: Player | undefined,
  rightPlayer: Player | undefined,
  statMode: StatMode,
): RadarStatRow[] {
  const leftStats = leftPlayer ? getStatsByMode(leftPlayer, statMode) : null;
  const rightStats = rightPlayer ? getStatsByMode(rightPlayer, statMode) : null;

  return RADAR_STATS.map(({ stat, key, max }) => {
    const left = leftStats ? leftStats[key] : 0;
    const right = rightStats ? rightStats[key] : 0;

    return {
      stat,
      playerOne: normalizeStat(left ?? 0, max),
      playerTwo: normalizeStat(right ?? 0, max),
      playerOneActual: left,
      playerTwoActual: right,
    };
  });
}
