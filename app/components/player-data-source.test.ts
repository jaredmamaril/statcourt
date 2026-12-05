import { describe, expect, it, vi } from "vitest";
import { players as localPlayers } from "./court-data";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
}));
// The database is unreachable.
vi.mock("./supabase-players", () => ({
  getSupabasePlayerCount: async () => 4000,
  getPlayersFromSupabasePage: async () => {
    throw new Error("database down");
  },
  getAllSeasonStatRowsByPlayerId: async () => {
    throw new Error("database down");
  },
}));
vi.mock("./season-context-source", () => ({
  getCachedLeagueThreeRates: async () => [],
  getCachedSeasonMaxTeamGames: async () => 0,
  getCurrentSeasonProgress: async () => ({ season: null, maxTeamGames: null }),
}));

describe("player data with the database unreachable", () => {
  it("serves the fallback players, but never builds pages or cache entries from them", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_SUPABASE_PLAYERS", "true");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getAppPlayers, getAppPlayersStrict, getAppPlayerShareCardSources } = await import(
      "./player-data-source"
    );

    try {
      // /api/players and similar players still get the fallback players...
      expect(await getAppPlayers()).toEqual(localPlayers);
      // ...but prerendered pages and cached results fail instead.
      await expect(getAppPlayersStrict()).rejects.toThrow("Could not load players.");
      await expect(getAppPlayerShareCardSources("peak")).rejects.toThrow();
    } finally {
      consoleError.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
