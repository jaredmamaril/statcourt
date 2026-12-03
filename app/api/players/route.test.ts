import { describe, expect, it, vi } from "vitest";
import type { Player } from "@/app/components/court-data";
import type { PlayerStatProfileMode } from "@/app/components/player-ratings";
import {
  getBestShooter,
  getPlayerDatabaseLeaders,
} from "@/app/components/players/player-page-stats";
import { makePlayer } from "@/app/lib/ai-search/test-fixtures";
import { getRankingPool, rankPlayers } from "@/app/lib/player-rankings";

// Career lines close to the real ones. On accuracy alone Kerr (45.4% from three) is
// first; with era-relative volume Curry is, which is what the server ranks.
const curry = makePlayer(
  1,
  "Stephen Curry",
  "G",
  {
    games: 1026, minutesPerGame: 34.3, ppg: 24.7, threePercent: 42.6, ftPercent: 91,
    threeAttemptsPerGame: 9.3, freeThrowAttemptsPerGame: 4.6, threePointVolumeIndex: 3.2,
  },
  {
    peak: {
      games: 158, minutesPerGame: 34, ppg: 28, threePercent: 43.6, ftPercent: 90.8,
      threeAttemptsPerGame: 10.7, freeThrowAttemptsPerGame: 4.9, threePointVolumeIndex: 3.4,
    },
    // 18 games into a season whose teams have played 20: rated only with the
    // season-progress floors (seasonTeamGames).
    current: {
      games: 18, minutesPerGame: 32, ppg: 25, threePercent: 40, ftPercent: 92,
      threeAttemptsPerGame: 11, freeThrowAttemptsPerGame: 4.5, threePointVolumeIndex: 3.3,
      seasonTeamGames: 20,
    },
  },
);
const kerr = makePlayer(2, "Steve Kerr", "G", {
  games: 910, minutesPerGame: 17.8, ppg: 6, threePercent: 45.4, ftPercent: 86.4,
  threeAttemptsPerGame: 1.76, freeThrowAttemptsPerGame: 0.95, threePointVolumeIndex: 1.3,
}, {
  peak: {
    games: 161, minutesPerGame: 22, ppg: 8, threePercent: 46, ftPercent: 85,
    threeAttemptsPerGame: 2.7, freeThrowAttemptsPerGame: 0.9, threePointVolumeIndex: 1.4,
  },
});
const shooter = makePlayer(3, "Active Shooter", "G", {
  games: 700, minutesPerGame: 31, ppg: 19, threePercent: 41, ftPercent: 85,
  threeAttemptsPerGame: 7.5, freeThrowAttemptsPerGame: 2, threePointVolumeIndex: 2.4,
}, {
  current: {
    games: 18, minutesPerGame: 30, ppg: 18, threePercent: 41, ftPercent: 88,
    threeAttemptsPerGame: 7, freeThrowAttemptsPerGame: 2.5, threePointVolumeIndex: 2.2,
    seasonTeamGames: 20,
  },
});
const serverPlayers: Player[] = [kerr, shooter, curry];

vi.mock("@/app/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  createIpRateLimitRules: () => [],
  createRateLimitResponse: () => new Response(null, { status: 429 }),
}));
vi.mock("@/app/components/player-data-source", () => ({
  getAppPlayerPage: async () => ({ players: serverPlayers, total: serverPlayers.length, hasMore: false }),
  getAppCurrentSeasonPlayerPage: async () => ({ players: serverPlayers, total: serverPlayers.length, hasMore: false }),
  getAppCurrentSeasonRules: async () => ({ seasonLabel: "2026-27", maxTeamGames: 20, minGames: 1 }),
}));

const { GET } = await import("./route");

// What /players and /rankings load: the players as the API serializes them.
async function getApiPlayers() {
  const response = await GET(new Request("http://localhost/api/players?page=1&limit=750"));
  const body = (await response.json()) as { players: Player[] };

  return body.players;
}

const MODES: PlayerStatProfileMode[] = ["career", "peak", "current"];

describe("/api/players and the shooting rankings", () => {
  it("keeps the fields the shooting rating reads", async () => {
    const apiCurry = (await getApiPlayers()).find((player) => player.id === curry.id);

    expect(apiCurry?.statProfiles?.career?.threePointVolumeIndex).toBe(3.2);
    expect(apiCurry?.statProfiles?.peak?.threePointVolumeIndex).toBe(3.4);
    expect(apiCurry?.statProfiles?.current).toMatchObject({ threePointVolumeIndex: 3.3, seasonTeamGames: 20 });
  });

  it.each(MODES)("gives the /players Best Shooter the server rankings' #1 (%s)", async (mode) => {
    const apiPlayers = await getApiPlayers();
    const serverTop = rankPlayers(getRankingPool(serverPlayers, mode), "shooting", mode)[0];

    expect(serverTop).toBeDefined();
    expect(getBestShooter(apiPlayers, mode)?.name).toBe(serverTop.name);
  });

  it("puts Stephen Curry first in the career sidebar, not Steve Kerr", async () => {
    const apiPlayers = await getApiPlayers();

    expect(getPlayerDatabaseLeaders(apiPlayers).bestShooter.name).toBe("Stephen Curry");
    expect(rankPlayers(apiPlayers, "shooting", "career")[0].name).toBe("Stephen Curry");
  });
});
