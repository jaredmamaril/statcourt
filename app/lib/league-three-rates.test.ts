import { describe, expect, it, vi } from "vitest";
import { LEAGUE_THREE_RATES_COMPLETED } from "./league-three-rates-data";
import { getRatesFromTeamRows, getSeasonsAfterTable, mergeLeagueThreeRates } from "./league-three-rates";

const seasonThreeAttemptRows = vi.fn(async (seasons: readonly string[]) =>
  seasons.flatMap((season) => [
    { season, games: 20, fg3a: 80 },
    { season, games: 20, fg3a: 60 },
    // Threes not tracked on this row: left out of the rate.
    { season, games: 20, fg3a: null },
  ]),
);

vi.mock("next/cache", () => ({ unstable_cache: (fn: (...args: unknown[]) => unknown) => fn }));
vi.mock("../components/supabase-players", () => ({
  getNewestSeasonFromSupabase: async () => "2026-27",
  getSeasonMaxTeamGamesStrict: async () => 20,
  getSeasonThreeAttemptRows: (seasons: readonly string[]) => seasonThreeAttemptRows(seasons),
}));

describe("league three-point rates", () => {
  it("has every completed season since threes were tracked in the generated table", () => {
    const seasons = Object.keys(LEAGUE_THREE_RATES_COMPLETED);

    expect(seasons[0]).toBe("1979-80");
    expect(seasons.length).toBeGreaterThanOrEqual(47);
    expect(Object.values(LEAGUE_THREE_RATES_COMPLETED).every((rate) => rate > 0 && rate < 10)).toBe(true);
  });

  it("reads live only the seasons newer than the table", () => {
    const table = { "2024-25": 3.5, "2025-26": 3.4 };

    expect(getSeasonsAfterTable("2026-27", table)).toEqual(["2026-27"]);
    expect(getSeasonsAfterTable("2027-28", table)).toEqual(["2026-27", "2027-28"]);
    expect(getSeasonsAfterTable("2025-26", table)).toEqual([]);
    expect(getSeasonsAfterTable(null, table)).toEqual([]);
  });

  it("computes live rates from team rows with tracked threes", () => {
    const rates = getRatesFromTeamRows([
      { season: "2026-27", games: 20, fg3a: 80 },
      { season: "2026-27", games: 20, fg3a: 60 },
      { season: "2026-27", games: 20, fg3a: null },
    ]);

    expect(rates).toEqual([["2026-27", 3.5]]);
    expect(mergeLeagueThreeRates(rates, { "2025-26": 3.4 })).toEqual([
      ["2025-26", 3.4],
      ["2026-27", 3.5],
    ]);
  });

  it("caches the table plus one small query for the season in progress", async () => {
    const { getCachedLeagueThreeRates, getCurrentSeasonProgress } = await import(
      "../components/season-context-source"
    );

    const rates = new Map(await getCachedLeagueThreeRates());

    expect(seasonThreeAttemptRows).toHaveBeenCalledWith(["2026-27"]);
    expect(rates.get("2026-27")).toBe(3.5);
    expect(rates.get("1979-80")).toBe(LEAGUE_THREE_RATES_COMPLETED["1979-80"]);
    expect(await getCurrentSeasonProgress()).toEqual({ season: "2026-27", maxTeamGames: 20 });
  });
});
