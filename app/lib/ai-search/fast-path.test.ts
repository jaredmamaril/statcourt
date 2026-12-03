import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { needsJudgment, rankingReason, searchReason } from "./fast-path";
import { AI_SEARCH_MODEL, MAX_REASON_LENGTH, runAiSearch } from "./search";
import { createFixtureData } from "./test-fixtures";
import { runTool } from "./tools";

type Block = Record<string, unknown>;

const data = createFixtureData();

function reply(content: Block[], stop_reason = "tool_use") {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: AI_SEARCH_MODEL,
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  };
}

const toolUse = (name: string, input: unknown, id = `tool_${name}`) => ({ type: "tool_use", id, name, input });
const submit = (input: unknown) => toolUse("submit_results", input);

function fakeClient(...responses: ReturnType<typeof reply>[]) {
  const create = vi.fn(async () => {
    const next = responses.shift();

    if (!next) throw new Error("no more scripted responses");

    return next;
  });

  return { client: { messages: { create } } as unknown as Anthropic, create };
}

const reboundingGuards = { position: "G", seasonFrom: 2010, sortBy: "rpg", minimums: { rpg: 7 } };
const modelAnswer = reply([submit({ refused: false, results: [{ slug: "russell-westbrook", reason: "A guard who rebounds." }] })]);

describe("needsJudgment", () => {
  it("flags searches the tool arguments can't express", () => {
    for (const query of [
      "players similar to Stephen Curry",
      "guards like Russell Westbrook",
      "compare Michael Jordan and Kobe Bryant",
      "Jordan vs Kobe",
      "Jordan vs. Kobe",
      "Magic versus Bird",
      "centers who can shoot threes",
      "forwards that can shoot",
      "big men who can pass",
      "LeBron compared to Jordan",
    ]) {
      expect(needsJudgment(query), query).toBe(true);
    }
  });

  it("lets plain filter-and-sort searches through", () => {
    for (const query of [
      "best rebounding guards since 2010",
      "top 10 peak players of all time",
      "best career free throw shooters, minimum 500 games",
      "players likely to win MVP",
      "best shot blockers since 2010",
    ]) {
      expect(needsJudgment(query), query).toBe(false);
    }
  });
});

describe("fast path", () => {
  it("answers a final search in one model call with reasons from our data", async () => {
    const { client, create } = fakeClient(reply([toolUse("search_players", { ...reboundingGuards, final: true })]));

    const result = await runAiSearch("best rebounding guards since 2010", { client, data });

    expect(create).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ outcome: "ok", path: "fast", cacheable: true, toolRounds: 1 });
    expect(result.results).toEqual([
      { slug: "russell-westbrook", name: "Russell Westbrook", reason: "10.7 RPG in 2016-17 · #1 among guards since 2010-11" },
    ]);
  });

  it("answers a final ranking with games limits applied", async () => {
    const { client, create } = fakeClient(
      reply([toolUse("get_rankings", { category: "overall", mode: "career", minGames: 1000, limit: 10, final: true })]),
    );

    const result = await runAiSearch("best players with 1000 career games", { client, data });

    expect(create).toHaveBeenCalledTimes(1);
    expect(result.path).toBe("fast");
    expect(result.results.map((item) => item.slug).sort()).toEqual(
      ["lebron-james", "russell-westbrook", "stephen-curry", "wilt-chamberlain"].sort(),
    );
    expect(result.results[0].reason).toBe("#1 in career overall rankings");
  });

  it("takes the model path when the query needs judgment, even with final: true", async () => {
    const { client, create } = fakeClient(
      reply([toolUse("search_players", { ...reboundingGuards, final: true })]),
      modelAnswer,
    );

    const result = await runAiSearch("guards like Russell Westbrook", { client, data });

    expect(create).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ path: "model", results: [{ slug: "russell-westbrook", reason: "A guard who rebounds." }] });
  });

  it("takes the model path without final, with several calls, or with no results", async () => {
    for (const [first, query] of [
      [[toolUse("search_players", reboundingGuards)], "best rebounding guards since 2010"],
      [
        [toolUse("search_players", { ...reboundingGuards, final: true }), toolUse("get_player", { player: "Stephen Curry" })],
        "best rebounding guards since 2010",
      ],
      [[toolUse("search_players", { ...reboundingGuards, minimums: { rpg: 30 }, final: true })], "guards with 30 rebounds"],
      [[toolUse("similar_players", { player: "Stephen Curry", final: true })], "best shooters"],
    ] as const) {
      const { client, create } = fakeClient(reply([...first]), modelAnswer);
      const result = await runAiSearch(query, { client, data });

      expect(create, query).toHaveBeenCalledTimes(2);
      expect(result.path).toBe("model");
    }
  });

  it("takes the model path on a tool input error, which the model then sees", async () => {
    const { client, create } = fakeClient(
      reply([toolUse("search_players", { ...reboundingGuards, seasonFrom: 2020, seasonTo: 2010, final: true })]),
      modelAnswer,
    );

    const result = await runAiSearch("best rebounding guards", { client, data });
    const secondCall = create.mock.calls[1] as unknown as [{ messages: { content: Block[] }[] }];

    expect(result.path).toBe("model");
    expect(secondCall[0].messages[2].content[0]).toMatchObject({ is_error: true });
  });

  it("caps results at 10 and the tool's limit", async () => {
    const { client } = fakeClient(reply([toolUse("get_rankings", { category: "overall", limit: 2, final: true })]));

    const result = await runAiSearch("top 2 players", { client, data });

    expect(result.results).toHaveLength(2);
  });
});

describe("server-written reasons", () => {
  it("states the search's stat, season and rank within the length cap", () => {
    expect(searchReason(reboundingGuards, { slug: "x", name: "X", season: "2016-17", stats: { rpg: 10.7 } }, 1)).toBe(
      "10.7 RPG in 2016-17 · #1 among guards since 2010-11",
    );
    expect(searchReason({ position: "F", mode: "current", sortBy: "ppg" }, { slug: "x", name: "X", stats: { ppg: 29.4 } }, 3)).toBe(
      "29.4 PPG this season · #3 among forwards",
    );
    expect(
      searchReason({ seasonFrom: 2015, minimums: { ppg: 30 } }, { slug: "x", name: "X", season: "2018-19", stats: { ppg: 36.1 } }, 2),
    ).toBe("36.1 PPG in 2018-19 · #2 by overall rating among players since 2015-16");
    expect(searchReason({ sortBy: "ftPercent", minGames: 500 }, { slug: "x", name: "X", stats: { ftPercent: 90.4 } }, 1)).toBe(
      "90.4% FT career · #1",
    );
    expect(rankingReason({ category: "shooting", mode: "current", position: "C" }, { slug: "x", name: "X", rank: 2, stats: {} })).toBe(
      "#2 in this season's shooting rankings among centers",
    );
    // No "among players" without a position or era filter.
    expect(rankingReason({ category: "shooting" }, { slug: "x", name: "X", rank: 2, stats: {} })).toBe(
      "#2 in career shooting rankings",
    );
    expect(searchReason({ sortBy: "ppg" }, { slug: "x", name: "X", stats: { ppg: 30.1 } }, 1)).toBe("30.1 PPG career · #1");
  });

  it("never exceeds the reason cap", () => {
    const reason = searchReason(
      { position: "G", seasonFrom: 1990, seasonTo: 1999, sortBy: "threeAttemptsPerGame" },
      { slug: "x", name: "X", season: "1995-96", stats: { threeAttemptsPerGame: 7.9 } },
      10,
    );

    expect(reason.length).toBeLessThanOrEqual(MAX_REASON_LENGTH);
  });
});

describe("get_rankings minGames", () => {
  it("drops players below the games limit in the chosen mode", async () => {
    const result = JSON.parse((await runTool(data, "get_rankings", { category: "overall", minGames: 1000 })).content);

    expect(result.results.map((row: { slug: string }) => row.slug)).not.toContain("nikola-jokic");
    expect(result.results).toHaveLength(4);
  });
});
