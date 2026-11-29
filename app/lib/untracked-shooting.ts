import { UNTRACKED_SHOOTING_CALIBRATION } from "./untracked-shooting-calibration";

// Shooting for players whose threes weren't tracked (before 1979-80), calibrated by
// percentile so the era itself is neither a penalty nor a bonus:
// 1. Their FG/FT shooting score (50% FG score + 50% FT score) is placed as a
//    percentile within the untracked players of the same stat mode.
// 2. They get the tracked players' shooting score at that same percentile.
// A median shooter of his era gets the tracked median; the era's best get a tracked
// top score. The percentile tables (101 points, 0th-100th) are generated per mode by
// scripts/build-untracked-shooting-calibration.ts from the player data.

export type ShootingCalibrationMode = "career" | "peak" | "current";

export type ShootingCalibrationTable = {
  // FG/FT shooting scores of untracked players, at percentiles 0-100.
  untracked: readonly number[];
  // Shooting scores of tracked players, at percentiles 0-100.
  tracked: readonly number[];
};

export type ShootingCalibration = Partial<
  Record<ShootingCalibrationMode, ShootingCalibrationTable>
>;

function isUsable(table: ShootingCalibrationTable | undefined) {
  return Boolean(
    table && table.untracked.length > 1 && table.untracked.length === table.tracked.length,
  );
}

// Percentile (0-100 scale of the table's points) of a value among sorted percentile
// points. A value equal to a flat run of points gets the run's middle.
export function getPercentilePosition(points: readonly number[], value: number) {
  const last = points.length - 1;

  if (value <= points[0]) return 0;
  if (value >= points[last]) return last;

  let lowest = points.findIndex((point) => point >= value);
  let highest = lowest;

  while (highest < last && points[highest + 1] <= value) highest += 1;

  if (points[lowest] === value) {
    while (lowest > 0 && points[lowest - 1] === value) lowest -= 1;

    return (lowest + highest) / 2;
  }

  const below = lowest - 1;

  return below + (value - points[below]) / (points[lowest] - points[below]);
}

export function getValueAtPosition(points: readonly number[], position: number) {
  const lower = Math.floor(position);
  const upper = Math.min(Math.ceil(position), points.length - 1);

  return points[lower] + (points[upper] - points[lower]) * (position - lower);
}

// The tracked shooting score at the untracked score's percentile. Uses the mode's
// table, else the career one; without any table the FG/FT score is used as is.
export function calibrateUntrackedShooting(
  fgFtScore: number,
  mode: ShootingCalibrationMode,
  calibration: ShootingCalibration = UNTRACKED_SHOOTING_CALIBRATION,
) {
  const table = isUsable(calibration[mode]) ? calibration[mode] : calibration.career;

  if (!table || !isUsable(table)) return fgFtScore;

  return getValueAtPosition(
    table.tracked,
    getPercentilePosition(table.untracked, fgFtScore),
  );
}
