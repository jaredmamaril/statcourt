import { describe, expect, it } from "vitest";
import {
  normalizeStat,
  statMaxValues,
  type Player,
  type PlayerStatProfile,
} from "./court-data";
import { getPlayerRating, getShootingScores, hasCareerLegacy } from "./player-ratings";
import { calibrateUntrackedShooting } from "../lib/untracked-shooting";

// Bill Russell's career (1956-69): no steals, blocks or threes were tracked yet.
const russellCareer: PlayerStatProfile = {
  profileType: "career",
  seasonLabel: "Career",
  games: 963,
  minutesPerGame: 42.3,
  ppg: 15.1,
  rpg: 22.5,
  apg: 4.3,
  spg: null,
  bpg: null,
  fgPercent: 44.0,
  threePercent: null,
  ftPercent: 56.1,
  threeMadePerGame: null,
  threeAttemptsPerGame: null,
  freeThrowAttemptsPerGame: 6.9,
};

function makePlayer(career: PlayerStatProfile): Player {
  return {
    id: 1,
    name: "Bill Russell",
    team: "BOS",
    position: "C",
    jerseyNumber: 6,
    stats: {
      games: career.games ?? 0,
      ppg: career.ppg ?? 0,
      rpg: career.rpg ?? null,
      apg: career.apg ?? 0,
      spg: career.spg,
      bpg: career.bpg,
      fgPercent: career.fgPercent ?? 0,
      threePercent: career.threePercent ?? null,
      ftPercent: career.ftPercent ?? 0,
    },
    statProfiles: { career, peak: { ...career, profileType: "peak" } },
    ratings: { defense: 99, starPower: 90, careerLegacy: 99 },
  };
}

const fgScore = normalizeStat(44.0, statMaxValues.fgPercent);
const ftScore = normalizeStat(56.1, statMaxValues.ftPercent);

describe("untracked threes (pre-1979-80)", () => {
  it("rates shooting from FG% and FT% only, calibrated against his era", () => {
    const scores = getShootingScores(russellCareer, "career");

    expect(scores.threesUntracked).toBe(true);
    expect(scores.fgFtScore).toBeCloseTo(fgScore * 0.5 + ftScore * 0.5, 10);
    expect(scores.shootingScore).toBeCloseTo(
      calibrateUntrackedShooting(scores.fgFtScore, "career"),
      10,
    );
  });

  it("keeps efficiency's FG, FT and scoring parts in proportion", () => {
    const scoringScore = normalizeStat(15.1, 28);
    const { efficiencyScore } = getShootingScores(russellCareer, "career");

    expect(efficiencyScore).toBeCloseTo(
      (fgScore * 0.4 + ftScore * 0.2 + scoringScore * 0.2) / 0.8,
      10,
    );
  });

  it("doesn't treat untracked threes as 0 attempts", () => {
    // The same line with threes tracked but never attempted gets the low-volume
    // penalty; untracked doesn't.
    const zeroAttempts = { ...russellCareer, threeAttemptsPerGame: 0, threeMadePerGame: 0 };
    const tracked = getShootingScores(zeroAttempts, "career");
    const untracked = getShootingScores(russellCareer, "career");

    expect(tracked.threesUntracked).toBe(false);
    expect(tracked.shootingScore).toBeLessThan(untracked.shootingScore);
    // Peak overall (Career overall has a legacy floor that would hide the difference).
    expect(getPlayerRating(makePlayer(zeroAttempts), "peakOverall")).toBeLessThan(
      getPlayerRating(makePlayer(russellCareer), "peakOverall"),
    );
  });

  it("doesn't change with stats that only exist for tracked threes", () => {
    // Untracked steals and blocks don't matter either: defense comes from ratings.
    const player = makePlayer(russellCareer);

    expect(getPlayerRating(player, "peakOverall")).toBe(
      getPlayerRating(
        makePlayer({ ...russellCareer, spg: 0, bpg: 0 }),
        "peakOverall",
      ),
    );
  });

  it("still leaves the player out of the shooting ranking", () => {
    expect(getPlayerRating(makePlayer(russellCareer), "shooting")).toBe(0);
  });

  it("keeps the built-in fallback players' formula (3P% without attempt data)", () => {
    const fallback = { ...russellCareer, threePercent: 30 };
    const scores = getShootingScores(fallback, "career");
    const threeScore = normalizeStat(30, statMaxValues.threePercent);

    expect(scores.threesUntracked).toBe(false);
    expect(scores.shootingScore).toBeCloseTo(threeScore * 0.7 + ftScore * 0.3, 10);
  });
});

describe("missing career legacy (issue #43)", () => {
  const withLegacy = makePlayer(russellCareer);
  const without: Player = { ...withLegacy, ratings: { defense: 99, starPower: 90 } };

  it("is detected", () => {
    expect(hasCareerLegacy(withLegacy)).toBe(true);
    expect(hasCareerLegacy(without)).toBe(false);
    expect(
      hasCareerLegacy({ ratings: { defense: 50, starPower: 50, careerLegacy: Number.NaN } }),
    ).toBe(false);
  });

  it("rates 0 on its own but keeps the overalls' existing fallback of 30", () => {
    const fallback: Player = { ...withLegacy, ratings: { ...without.ratings, careerLegacy: 30 } };

    expect(getPlayerRating(without, "careerLegacy", "career")).toBe(0);
    for (const category of ["careerOverall", "currentOverall", "peakOverall"] as const) {
      expect(getPlayerRating(without, category, "career")).toBe(
        getPlayerRating(fallback, category, "career"),
      );
    }
  });
});
