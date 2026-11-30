import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AI_SEARCH_TOOLS, MAX_RESULTS_PER_TOOL, runTool } from "./tools";
import { createFixtureData } from "./test-fixtures";

const data = createFixtureData();

async function call(name: string, input: unknown) {
  const result = await runTool(data, name, input);

  return { ...result, json: result.isError ? null : JSON.parse(result.content) };
}

describe("tool argument validation", () => {
  it("rejects non-object arguments", async () => {
    for (const input of [null, "guards", 42, ["G"]]) {
      expect((await call("search_players", input)).isError).toBe(true);
    }
  });

  it("rejects unknown positions, modes, stats and sort keys with a message", async () => {
    expect((await call("search_players", { position: "PG" })).content).toMatch(/position must be one of: G, F, C/);
    expect((await call("search_players", { mode: "prime" })).isError).toBe(true);
    expect((await call("search_players", { minimums: { dunks: 2 } })).content).toMatch(/not a stat/);
    expect((await call("search_players", { sortBy: "salary" })).isError).toBe(true);
  });

  it("rejects bad numbers and impossible ranges", async () => {
    expect((await call("search_players", { minimums: { rpg: "ten" } })).isError).toBe(true);
    expect((await call("search_players", { minimums: { rpg: 1e9 } })).isError).toBe(true);
    expect((await call("search_players", { seasonFrom: 2020, seasonTo: 2010 })).isError).toBe(true);
    expect((await call("search_players", { limit: "all" })).isError).toBe(true);
  });

  it("clamps the result limit", async () => {
    const { json } = await call("search_players", { limit: 10_000 });

    expect(json.results.length).toBeLessThanOrEqual(MAX_RESULTS_PER_TOOL);
  });

  it("returns an error for unknown tools instead of throwing", async () => {
    expect(await runTool(data, "run_sql", { sql: "select * from user_profiles" })).toEqual({
      content: "Unknown tool: run_sql.",
      isError: true,
    });
  });

  it("requires 2-4 players to compare", async () => {
    expect((await call("compare_players", { players: ["curry"] })).isError).toBe(true);
    expect((await call("compare_players", { players: ["a", "b", "c", "d", "e"] })).isError).toBe(true);
  });
});

describe("search_players", () => {
  it("filters by position and a qualifying season in the range", async () => {
    const { json } = await call("search_players", {
      position: "G",
      seasonFrom: 2010,
      minimums: { rpg: 7 },
      sortBy: "rpg",
    });

    // Westbrook's 2016-17 qualifies; his 2008-09 (4.9 rpg) doesn't count.
    expect(json.results.map((r: { slug: string }) => r.slug)).toEqual(["russell-westbrook"]);
    expect(json.results[0].season).toBe("2016-17");
    expect(json.results[0].stats.rpg).toBe(10.7);
  });

  it("ignores seasons with too few games", async () => {
    const { json } = await call("search_players", { seasonFrom: 2026, minimums: { rpg: 15 } });

    expect(json.matches).toBe(0);
  });

  it("never lets an untracked stat (null) meet a threshold", async () => {
    const { json } = await call("search_players", { position: "C", minimums: { spg: 0 } });

    expect(json.results.map((r: { slug: string }) => r.slug)).not.toContain("wilt-chamberlain");
  });

  it("uses the Current Season pool in current mode", async () => {
    const { json } = await call("search_players", { mode: "current" });

    expect(json.results.map((r: { slug: string }) => r.slug).sort()).toEqual(
      ["lebron-james", "nikola-jokic", "stephen-curry"].sort(),
    );
  });

  it("returns canonical slugs (ID suffix for shared names)", async () => {
    const { json } = await call("search_players", { position: "G", limit: 25 });
    const slugs = json.results.map((r: { slug: string }) => r.slug);

    expect(slugs).toContain("mike-james-2229");
    expect(slugs).toContain("mike-james-1628455");
  });
});

describe("player lookups", () => {
  it("finds a player by full name or slug, accents included", async () => {
    expect((await call("get_player", { player: "Nikola Jokic" })).json.slug).toBe("nikola-jokic");
    expect((await call("get_player", { player: "stephen-curry" })).json.name).toBe("Stephen Curry");
  });

  it("asks for a specific slug when a name is shared", async () => {
    const result = await call("get_player", { player: "Mike James" });

    expect(result.isError).toBe(true);
    expect(result.content).toContain("mike-james-2229");
  });

  it("treats regex characters in names as plain text", async () => {
    for (const player of [".*", "(a+)+$", "[", "Stephen.*"]) {
      const result = await call("get_player", { player });

      expect(result.isError).toBe(true);
      expect(result.content).toMatch(/No player matches/);
    }
  });

  it("never builds a regex from model input", () => {
    const source = readFileSync("app/lib/ai-search/tools.ts", "utf8") + readFileSync("app/lib/player-slug.ts", "utf8");

    expect(source).not.toMatch(/new RegExp|RegExp\(/);
  });

  it("returns rankings, similar players and comparisons with slugs only from our data", async () => {
    const rankings = (await call("get_rankings", { category: "overall", mode: "peak", limit: 3 })).json;
    const similar = (await call("similar_players", { player: "Stephen Curry", limit: 3 })).json;
    const compared = (await call("compare_players", { players: ["Stephen Curry", "LeBron James"] })).json;

    expect(rankings.results.length).toBeGreaterThan(0);
    expect(similar.results.every((r: { slug: string }) => r.slug !== "stephen-curry")).toBe(true);
    expect(compared.players.map((p: { slug: string }) => p.slug)).toEqual(["stephen-curry", "lebron-james"]);
  });
});

describe("tool definitions", () => {
  it("offers only read-only player tools plus submit_results", () => {
    expect(AI_SEARCH_TOOLS.map((tool) => tool.name)).toEqual([
      "search_players",
      "get_player",
      "get_rankings",
      "similar_players",
      "compare_players",
      "submit_results",
    ]);
  });
});
