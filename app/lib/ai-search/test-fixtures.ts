// Test-only fixtures for the AI search tests (imported by *.test.ts files only).
import type { Player, PlayerStatProfile, Position } from "../../components/court-data";
import type { AiSearchData } from "./data";
import type { SeasonLine } from "./seasons";

type Line = Omit<PlayerStatProfile, "profileType">;

function profile(profileType: PlayerStatProfile["profileType"], line: Line): PlayerStatProfile {
  return {
    profileType,
    minutesPerGame: 34,
    threeMadePerGame: line.threePercent == null ? null : 1,
    freeThrowAttemptsPerGame: 4,
    ...line,
  };
}

export function makePlayer(
  id: number,
  name: string,
  position: Position,
  career: Line,
  { nbaId = 1000 + id, current, peak }: { nbaId?: number; current?: Line; peak?: Line } = {},
): Player {
  return {
    id,
    nbaId,
    name,
    team: "BOS",
    position,
    jerseyNumber: id,
    ratings: { defense: 70, starPower: 70, careerLegacy: 50 },
    rosterStatus: current ? "active" : "inactive",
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
    statProfiles: {
      career: profile("career", { seasonLabel: "Career", ...career }),
      ...(current && { current: profile("current", { seasonLabel: "2026-27", ...current }) }),
      ...(peak && { peak: profile("peak", { seasonLabel: "2016-17 to 2017-18", ...peak }) }),
    },
  };
}

const modern = { spg: 1.2, bpg: 0.5, fgPercent: 46, threePercent: 36, ftPercent: 80, threeAttemptsPerGame: 5 };

export const westbrook = makePlayer(1, "Russell Westbrook", "G", { games: 1200, ppg: 21.7, rpg: 7, apg: 8.1, ...modern }, {
  peak: { games: 161, ppg: 28.6, rpg: 10.4, apg: 10.3, ...modern },
});
export const curry = makePlayer(2, "Stephen Curry", "G", { games: 1080, ppg: 24.7, rpg: 4.7, apg: 6.4, ...modern, threePercent: 42.3, threeAttemptsPerGame: 9.4 }, {
  current: { games: 15, ppg: 26, rpg: 4.5, apg: 6, ...modern },
  peak: { games: 158, ppg: 27.3, rpg: 5.4, apg: 6.7, ...modern, threePercent: 44.4, threeAttemptsPerGame: 10 },
});
export const jokic = makePlayer(3, "Nikola Jokić", "C", { games: 825, ppg: 22.3, rpg: 11.1, apg: 7.6, ...modern, fgPercent: 56 }, {
  current: { games: 15, ppg: 27.4, rpg: 12.3, apg: 10.5, ...modern },
  peak: { games: 150, ppg: 27.7, rpg: 12.6, apg: 10, ...modern },
});
// Pre-1979: steals, blocks and threes weren't tracked.
export const wilt = makePlayer(4, "Wilt Chamberlain", "C", {
  games: 1045, ppg: 30.1, rpg: 22.9, apg: 4.4, spg: null, bpg: null, fgPercent: 54, threePercent: null, ftPercent: 51.1, threeAttemptsPerGame: null,
}, { peak: { games: 160, ppg: 47.6, rpg: 25, apg: 2.9, spg: null, bpg: null, fgPercent: 51.6, threePercent: null, ftPercent: 60.4, threeAttemptsPerGame: null } });
// Two players named Mike James: the bare slug is ambiguous.
export const mikeJamesA = makePlayer(5, "Mike James", "G", { games: 300, ppg: 9, rpg: 2, apg: 3, ...modern }, { nbaId: 2229 });
export const mikeJamesB = makePlayer(6, "Mike James", "G", { games: 120, ppg: 8, rpg: 2.5, apg: 4, ...modern }, { nbaId: 1628455 });
export const lebron = makePlayer(7, "LeBron James", "F", { games: 1636, ppg: 26.7, rpg: 7.5, apg: 7.4, ...modern }, {
  current: { games: 14, ppg: 18.4, rpg: 7.4, apg: 7.4, ...modern },
  peak: { games: 154, ppg: 29.9, rpg: 7.5, apg: 7.8, ...modern },
});

export const fixturePlayers = [westbrook, curry, jokic, wilt, mikeJamesA, mikeJamesB, lebron];

function season(startYear: number, games: number, line: Partial<SeasonLine>, qualifies = true): SeasonLine {
  return {
    season: `${startYear}-${String(startYear + 1).slice(-2)}`,
    startYear,
    games,
    minutesPerGame: 34,
    ppg: 20,
    rpg: 5,
    apg: 5,
    spg: 1,
    bpg: 0.5,
    fgPercent: 46,
    threePercent: 35,
    ftPercent: 80,
    threeMadePerGame: 1,
    threeAttemptsPerGame: 4,
    freeThrowAttemptsPerGame: 4,
    qualifies,
    ...line,
  };
}

export const fixtureSeasons = new Map<number, SeasonLine[]>([
  [westbrook.id, [season(2008, 82, { rpg: 4.9 }), season(2016, 81, { ppg: 31.6, rpg: 10.7, apg: 10.4 })]],
  [curry.id, [season(2015, 79, { ppg: 30.1, rpg: 5.4, threePercent: 45.4 }), season(2026, 15, { rpg: 4.5 })]],
  [jokic.id, [season(2021, 74, { rpg: 13.8, apg: 7.9 }), season(2026, 15, { rpg: 12.3 })]],
  [wilt.id, [season(1961, 80, { ppg: 50.4, rpg: 25.7, spg: null, bpg: null, threePercent: null, threeAttemptsPerGame: null })]],
  // Too few games to qualify: never matches a season search.
  [lebron.id, [season(2026, 3, { rpg: 20 }, false)]],
]);

export function createFixtureData(overrides: Partial<AiSearchData> = {}): AiSearchData {
  return {
    getPlayers: async () => fixturePlayers,
    getCurrentSeasonPlayers: async () => [curry, jokic, lebron],
    getSeasons: async () => fixtureSeasons,
    ...overrides,
  };
}
