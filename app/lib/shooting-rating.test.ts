import { describe, expect, it } from "vitest";
import { getPlayerRating } from "../components/player-ratings";
import { getPlayerDatabaseLeaders } from "../components/players/player-page-stats";
import { makePlayer } from "./ai-search/test-fixtures";
import {
  getLeagueThreeRates,
  getThreePointVolumeIndex,
  consolidateSeasons,
  type SeasonStatRow,
} from "./player-peak";
import { rankPlayers } from "./player-rankings";
import { withSeasonTeamGames } from "./player-season";
import { getShootingRating, getShootingSample, getShootingScore, SHOOTING_SAMPLE } from "./shooting-rating";

// Career lines close to the real ones (3P%, FT%, attempts per game, volume index).
const rayAllen = makePlayer(1, "Ray Allen", "G", {
  games: 1300, ppg: 18.9, fgPercent: 45.2, threePercent: 40, ftPercent: 89.4,
  threeAttemptsPerGame: 5.7, freeThrowAttemptsPerGame: 3.8, threePointVolumeIndex: 3.53,
});
const laMelo = makePlayer(2, "LaMelo Ball", "G", {
  games: 322, ppg: 20.6, fgPercent: 41.7, threePercent: 36.5, ftPercent: 84.5,
  threeAttemptsPerGame: 8.8, freeThrowAttemptsPerGame: 3.4, threePointVolumeIndex: 2.63,
});
const nash = makePlayer(3, "Steve Nash", "G", {
  games: 1217, ppg: 14.3, fgPercent: 49, threePercent: 42.8, ftPercent: 90.4,
  threeAttemptsPerGame: 3.2, freeThrowAttemptsPerGame: 2.8, threePointVolumeIndex: 2.03,
});
// 10 for 15 from three in his last season: 66.7% on 15 career attempts.
const maravich = makePlayer(4, "Pete Maravich", "G", {
  games: 658, ppg: 24.2, fgPercent: 44.1, threePercent: 66.7, ftPercent: 82,
  threeAttemptsPerGame: 0.02, freeThrowAttemptsPerGame: 6.6, threePointVolumeIndex: 1.22,
});
// Threes not tracked.
const jerryWest = makePlayer(5, "Jerry West", "G", {
  games: 932, ppg: 27, fgPercent: 47.4, threePercent: null, ftPercent: 81.4,
  threeAttemptsPerGame: null, freeThrowAttemptsPerGame: 8.8, threePointVolumeIndex: null,
});
const players = [laMelo, maravich, jerryWest, nash, rayAllen];

const career = (player: typeof rayAllen) => getPlayerRating(player, "shooting", "career");

describe("shooting rating", () => {
  it("ranks accurate, high-volume-for-their-era shooters above a raw-volume one", () => {
    expect(career(rayAllen)).toBeGreaterThan(career(laMelo));
    expect(career(nash)).toBeGreaterThan(career(laMelo));
    expect(rankPlayers(players, "shooting", "career").map((p) => p.name)).toEqual([
      "Ray Allen",
      "Steve Nash",
      "LaMelo Ball",
    ]);
  });

  it("needs career attempt floors, so a 15-attempt career from three isn't rated", () => {
    expect(career(maravich)).toBe(0);
    expect(SHOOTING_SAMPLE.career).toMatchObject({ threeAttempts: 1000, freeThrowAttempts: 500 });
  });

  it("doesn't rate players whose threes weren't tracked", () => {
    expect(career(jerryWest)).toBe(0);
  });

  it("scales the floors to the mode's sample", () => {
    const twoSeasons = {
      games: 150, minutesPerGame: 34, threePercent: 40, ftPercent: 88,
      threeAttemptsPerGame: 3, freeThrowAttemptsPerGame: 2, threePointVolumeIndex: 2,
    };

    // 450 threes and 300 free throws: enough for a peak, not for a career.
    expect(getShootingRating(twoSeasons, "peak")).toBeGreaterThan(0);
    expect(getShootingRating(twoSeasons, "career")).toBe(0);
    expect(getShootingRating({ ...twoSeasons, games: 30 }, "current")).toBe(0);
    expect(getShootingRating({ ...twoSeasons, games: 40 }, "current")).toBeGreaterThan(0);
  });

  it("uses only accuracy, in the same proportions, without a volume index", () => {
    const stats = {
      games: 800, minutesPerGame: 30, threePercent: 37.5, ftPercent: 81,
      threeAttemptsPerGame: 4, freeThrowAttemptsPerGame: 3,
    };

    // 3P 50/100 and FT 50/100 -> 50 either way; the index then adds its own part.
    expect(getShootingScore({ ...stats, threePointVolumeIndex: null }, "career")).toBe(50);
    expect(getShootingScore({ ...stats, threePointVolumeIndex: 3.5 }, "career")).toBe(62.5);
  });

  it("scales the current-mode floors with the season's progress", () => {
    // 20 team games of 82: 7 games, 25 threes, 13 free throws.
    expect(getShootingSample("current", 20)).toEqual({ games: 7, minutesPerGame: 15, threeAttempts: 25, freeThrowAttempts: 13 });
    expect(getShootingSample("current", 90)).toEqual(SHOOTING_SAMPLE.current);
    expect(getShootingSample("current", null)).toEqual(SHOOTING_SAMPLE.current);
    expect(getShootingSample("career", 20)).toEqual(SHOOTING_SAMPLE.career);

    // 18 games into a 20-game-old season: rated once the season's progress is known.
    const early = makePlayer(6, "Early Season", "G", { games: 600, threePercent: 38, ftPercent: 85, threeAttemptsPerGame: 6 }, {
      current: { games: 18, minutesPerGame: 32, threePercent: 41, ftPercent: 88, threeAttemptsPerGame: 7, freeThrowAttemptsPerGame: 3, threePointVolumeIndex: 2 },
    });
    const season = early.statProfiles!.current!.seasonLabel ?? null;

    expect(getPlayerRating(early, "shooting", "current")).toBe(0);
    expect(getPlayerRating(withSeasonTeamGames(early, season, 20), "shooting", "current")).toBeGreaterThan(0);
  });

  it("marks only a current profile in the season in progress", () => {
    const season = laMelo.statProfiles?.current?.seasonLabel ?? null;
    const active = makePlayer(7, "Active", "G", { games: 300 }, { current: { games: 18 } });
    const activeSeason = active.statProfiles!.current!.seasonLabel ?? null;

    expect(withSeasonTeamGames(active, activeSeason, 20).statProfiles?.current?.seasonTeamGames).toBe(20);
    expect(withSeasonTeamGames(active, "2019-20", 20)).toBe(active);
    expect(withSeasonTeamGames(laMelo, season, 20)).toBe(laMelo);
  });

  it("gives the /players Best Shooter the rankings' #1", () => {
    expect(getPlayerDatabaseLeaders(players).bestShooter.name).toBe("Ray Allen");
  });
});

describe("era-relative three-point volume", () => {
  const row = (season: string, team: string, games: number, fg3a: number | null): SeasonStatRow => ({
    season, team, games, pts: games * 10, fg3a,
  });

  it("compares attempts with the league rate of the same seasons, counting traded seasons once", () => {
    const rates = getLeagueThreeRates([
      [row("1989-90", "IND", 80, 240), row("2019-20", "TOT", 60, 240), row("2019-20", "AAA", 30, 120), row("2019-20", "BBB", 30, 120)],
      [row("1989-90", "BOS", 80, 0), row("2019-20", "BOS", 60, 240)],
      [row("1975-76", "LAL", 82, null)],
    ]);

    expect(Object.fromEntries(rates)).toEqual({ "1989-90": 1.5, "2019-20": 4 });

    // 480 attempts / (80 x 1.5 + 60 x 4 = 360) = 1.333.
    const seasons = consolidateSeasons([row("1989-90", "IND", 80, 240), row("2019-20", "IND", 60, 240)]);
    expect(getThreePointVolumeIndex(seasons, rates)).toBe(1.333);
    expect(getThreePointVolumeIndex(seasons, undefined)).toBeNull();
  });
});
