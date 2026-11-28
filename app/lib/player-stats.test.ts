import { describe, expect, it } from "vitest";
import type { Player } from "../components/court-data";
import {
  formatStat,
  getStatModeForRating,
  getStatsByMode,
  untrackedAsZero,
  UNTRACKED_STAT,
} from "./player-stats";

function makePlayer(statProfiles: Player["statProfiles"]): Player {
  return {
    id: 1,
    name: "Wilt Chamberlain",
    team: "LAL",
    position: "C",
    jerseyNumber: 13,
    stats: { games: 1045, ppg: 30.1, rpg: 22.9, apg: 4.4, spg: null, bpg: null, fgPercent: 54.0, threePercent: null, ftPercent: 51.1 },
    statProfiles,
    ratings: { defense: 90, starPower: 95 },
  };
}

const career = {
  profileType: "career" as const,
  games: 1045,
  ppg: 30.1,
  rpg: 22.9,
  apg: 4.4,
  spg: null,
  bpg: null,
  fgPercent: 54.0,
  threePercent: null,
  ftPercent: 51.1,
};

describe("getStatsByMode", () => {
  it("reads the mode's profile and falls back to career", () => {
    const peak = { ...career, profileType: "peak" as const, ppg: 50.4 };
    const player = makePlayer({ career, peak });

    expect(getStatsByMode(player, "peak").ppg).toBe(50.4);
    expect(getStatsByMode(player, "current").ppg).toBe(30.1);
    expect(getStatsByMode(player, "career").ppg).toBe(30.1);
  });

  it("keeps untracked stats null instead of filling them from another source", () => {
    const player = makePlayer({ career });
    // The players columns used to store 0 for untracked stats.
    player.stats = { ...player.stats, spg: 0, bpg: 0, threePercent: 0 };

    const stats = getStatsByMode(player, "peak");

    expect([stats.spg, stats.bpg, stats.threePercent]).toEqual([null, null, null]);
  });

  it("uses the players columns only without any profile", () => {
    const player = makePlayer(undefined);

    expect(getStatsByMode(player, "current")).toMatchObject({ ppg: 30.1, spg: null });
  });

  it("maps rating tabs to their stat mode", () => {
    expect(getStatModeForRating("peakOverall")).toBe("peak");
    expect(getStatModeForRating("currentOverall")).toBe("current");
    expect(getStatModeForRating("shooting")).toBe("career");
  });
});

describe("formatting and threshold rules", () => {
  it("shows untracked stats as an em dash", () => {
    expect(formatStat(null)).toBe(UNTRACKED_STAT);
    expect(UNTRACKED_STAT).toBe("—");
    expect(formatStat(22.5)).toBe("22.5");
    expect(formatStat(0)).toBe("0.0");
  });

  it("treats untracked stats as 0 for threshold rules", () => {
    const stats = untrackedAsZero(getStatsByMode(makePlayer({ career }), "career"));

    expect(stats.spg).toBe(0);
    expect(stats.ppg).toBe(30.1);
  });
});
