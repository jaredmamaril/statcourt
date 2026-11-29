import { describe, expect, it } from "vitest";
import { getShootingScores } from "../components/player-ratings";
import {
  calibrateUntrackedShooting,
  getPercentilePosition,
  getValueAtPosition,
  type ShootingCalibrationMode,
} from "./untracked-shooting";
import { UNTRACKED_SHOOTING_CALIBRATION } from "./untracked-shooting-calibration";

const MODES: ShootingCalibrationMode[] = ["career", "peak", "current"];

// A 1970s peak line with threes untracked.
function seventiesPeak(fgPercent: number, ftPercent: number) {
  return { ppg: 20, fgPercent, ftPercent, threePercent: null, threeAttemptsPerGame: null };
}

describe("percentile calibration", () => {
  const table = {
    untracked: [40, 50, 60, 70, 80],
    tracked: [-20, 0, 20, 40, 60],
  };

  it("maps a score to the tracked score at the same percentile", () => {
    expect(calibrateUntrackedShooting(60, "career", { career: table })).toBe(20);
    expect(calibrateUntrackedShooting(65, "career", { career: table })).toBe(30);
  });

  it("clamps scores outside the untracked range", () => {
    expect(calibrateUntrackedShooting(10, "career", { career: table })).toBe(-20);
    expect(calibrateUntrackedShooting(99, "career", { career: table })).toBe(60);
  });

  it("puts a value on a flat run of percentiles in the run's middle", () => {
    expect(getPercentilePosition([0, 5, 5, 5, 10], 5)).toBe(2);
    expect(getValueAtPosition([0, 10, 20], 1.5)).toBe(15);
  });

  it("falls back to the career table, then to the FG/FT score", () => {
    expect(calibrateUntrackedShooting(60, "peak", { career: table })).toBe(20);
    expect(calibrateUntrackedShooting(60, "peak", {})).toBe(60);
  });
});

describe("generated calibration", () => {
  it("has a table for every mode", () => {
    for (const mode of MODES) {
      const modeTable = UNTRACKED_SHOOTING_CALIBRATION[mode];

      expect(modeTable?.untracked).toHaveLength(101);
      expect(modeTable?.tracked).toHaveLength(101);
    }
  });

  it("gives each era's median and top shooters the tracked median and top scores", () => {
    for (const mode of MODES) {
      const { untracked, tracked } = UNTRACKED_SHOOTING_CALIBRATION[mode]!;

      expect(calibrateUntrackedShooting(untracked[50], mode)).toBeCloseTo(tracked[50], 1);
      expect(calibrateUntrackedShooting(untracked[95], mode)).toBeCloseTo(tracked[95], 1);
    }
  });

  it("rates a median 1970s shooter close to the tracked median", () => {
    // 44% FG, 74% FT: about the middle of the pre-1979 peak pool.
    const { tracked } = UNTRACKED_SHOOTING_CALIBRATION.peak!;
    const score = getShootingScores(seventiesPeak(44, 74), "peak").shootingScore;

    expect(score).toBeGreaterThan(tracked[35]);
    expect(score).toBeLessThan(tracked[65]);
  });

  it("rates a top shooter of his era like a tracked top shooter", () => {
    // Rick Barry-like peak: 47% FG, 90% FT.
    const { tracked } = UNTRACKED_SHOOTING_CALIBRATION.peak!;
    const score = getShootingScores(seventiesPeak(47, 90), "peak").shootingScore;

    expect(score).toBeGreaterThan(tracked[90]);
  });

  it("no longer rates the era above tracked players on average", () => {
    // Before calibration the median untracked FG/FT score was far above the tracked
    // median; after it, the medians match.
    for (const mode of MODES) {
      const { untracked, tracked } = UNTRACKED_SHOOTING_CALIBRATION[mode]!;

      expect(untracked[50]).toBeGreaterThan(tracked[50]);
      expect(calibrateUntrackedShooting(untracked[50], mode)).toBeCloseTo(tracked[50], 1);
    }
  });
});
