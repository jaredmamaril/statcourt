import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Proves the AI search tools only read public player data: every tool runs through
// the real data layer (app/lib/ai-search/data.ts and the app's cached readers) against
// a recording stand-in for the Supabase client, and must touch only these tables.
const PUBLIC_PLAYER_TABLES = ["players", "player_stat_profiles", "player_directory", "player_season_stats"];
const USER_TABLES = [
  "user_profiles",
  "public_profiles",
  "favorite_players",
  "saved_lineups",
  "recent_players",
  "user_activity",
  "user_follows",
  "user_settings",
  "user_compare_slots",
  "user_reports",
  "user_signins",
  "user_devices",
  "feedback_items",
  "feedback_votes",
  "security_events",
  "admin_users",
  "avatars",
];

const tablesRead: string[] = [];

const playerRows = [
  { id: 1, nba_id: 201939, name: "Stephen Curry", team: "GSW", position: "G", jersey_number: 30, games: 1079, ppg: 24.7, rpg: 4.6, apg: 6.4, spg: 1.5, bpg: 0.2, fg_percent: 47.2, three_percent: 42.3, ft_percent: 91.3, defense_rating: 70, star_power: 100, career_legacy: 96, stats_source: "career_totals", fallback_image: "/x.png" },
  { id: 2, nba_id: 76375, name: "Wilt Chamberlain", team: "LAL", position: "C", jersey_number: 13, games: 1045, ppg: 30.1, rpg: 22.9, apg: 4.4, spg: null, bpg: null, fg_percent: 54, three_percent: null, ft_percent: 51.1, defense_rating: 90, star_power: 100, career_legacy: 99, stats_source: "career_totals", fallback_image: "/y.png" },
];
const profileRows = playerRows.map((row) => ({
  player_id: row.id, nba_id: row.nba_id, profile_type: "career", season_label: "Career", games: row.games, minutes_per_game: 35,
  ppg: row.ppg, rpg: row.rpg, apg: row.apg, spg: row.spg, bpg: row.bpg, fg_percent: row.fg_percent, three_percent: row.three_percent,
  ft_percent: row.ft_percent, three_made_per_game: null, three_attempts_per_game: row.three_percent == null ? null : 9, free_throw_attempts_per_game: 4,
}));
const seasonRows = [
  { id: 1, player_id: 1, season: "2015-16", team: "GSW", games: 79, pts: 2375, reb: 430, ast: 527, stl: 169, blk: 15, fgm: 805, fga: 1598, fg3m: 402, fg3a: 886, ftm: 363, fta: 400, minutes: 2700 },
  { id: 2, player_id: 2, season: "1961-62", team: "PHW", games: 80, pts: 4029, reb: 2052, ast: 192, stl: null, blk: null, fgm: 1597, fga: 3159, fg3m: null, fg3a: null, ftm: 835, fta: 1363, minutes: 3882 },
];
const rowsByTable: Record<string, unknown[]> = {
  players: playerRows,
  player_stat_profiles: profileRows,
  player_directory: [{ nba_id: 201939, roster_status: 1, imported_at: new Date().toISOString() }],
  player_season_stats: seasonRows,
};

function query(table: string) {
  let rows = rowsByTable[table] ?? [];
  let countOnly = false;
  const builder = {
    select: (_columns?: string, options?: { head?: boolean }) => {
      countOnly = Boolean(options?.head);
      return builder;
    },
    range: (from: number, to: number) => {
      rows = rows.slice(from, to + 1);
      return builder;
    },
    limit: (count: number) => {
      rows = rows.slice(0, count);
      return builder;
    },
    then: (resolve: (value: unknown) => void) =>
      resolve({ data: countOnly ? null : rows, count: (rowsByTable[table] ?? []).length, error: null }),
  } as Record<string, unknown>;

  for (const method of ["eq", "neq", "gt", "gte", "lt", "not", "in", "is", "order"]) builder[method] = () => builder;

  return builder;
}

vi.mock("../../components/supabase-client", () => ({
  supabase: {
    from: (table: string) => {
      tablesRead.push(table);
      return query(table);
    },
  },
}));
// The data cache passes through (each call reads the stand-in).
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn }));

beforeAll(() => vi.stubEnv("NEXT_PUBLIC_USE_SUPABASE_PLAYERS", "true"));
afterAll(() => vi.unstubAllEnvs());

describe("AI search data access", () => {
  it("reads only public player tables, whatever the tools are asked", async () => {
    const { aiSearchData } = await import("./data");
    const { runTool } = await import("./tools");
    const calls: [string, unknown][] = [
      ["search_players", { position: "G", minimums: { ppg: 10 } }],
      ["search_players", { seasonFrom: 1960, minimums: { rpg: 10 } }],
      ["search_players", { mode: "current" }],
      ["get_player", { player: "Stephen Curry" }],
      ["get_rankings", { category: "overall", mode: "peak" }],
      ["get_rankings", { category: "scoring", mode: "current" }],
      ["similar_players", { player: "Wilt Chamberlain" }],
      ["compare_players", { players: ["Stephen Curry", "Wilt Chamberlain"] }],
      // Attempts to reach user data have no tool to go through.
      ["get_user", { username: "admin" }],
      ["search_players", { table: "user_profiles" }],
      ["get_player", { player: "user_profiles" }],
    ];

    for (const [name, input] of calls) await runTool(aiSearchData, name, input);

    // Season rows come back from the chunked loader intact: Wilt's 1961-62 (from totals).
    const seasonSearch = await runTool(aiSearchData, "search_players", { seasonFrom: 1960, seasonTo: 1969 });
    expect(JSON.parse(seasonSearch.content).results).toMatchObject([
      { slug: "wilt-chamberlain", season: "1961-62", stats: { ppg: 50.4, rpg: 25.7 } },
    ]);

    expect(tablesRead.length).toBeGreaterThan(0);
    expect(new Set(tablesRead)).toEqual(new Set(PUBLIC_PLAYER_TABLES));
    expect(tablesRead.filter((table) => USER_TABLES.includes(table))).toEqual([]);
  });
});

// Source files (not tests or fixtures) under a folder.
function listSourceFiles(path: string): string[] {
  if (statSync(path).isDirectory()) {
    return readdirSync(path).flatMap((name) => listSourceFiles(join(path, name)));
  }

  return /\.(ts|tsx)$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.endsWith("test-fixtures.ts")
    ? [path]
    : [];
}

describe("AI search source", () => {
  const files = ["app/lib/ai-search", "app/api/ai-search", "app/components/ai-search"].flatMap((path) =>
    listSourceFiles(path),
  );
  const source = files.map((file) => readFileSync(file, "utf8")).join("\n");

  it("covers the route, the library and the results component", () => {
    expect(files.length).toBeGreaterThanOrEqual(8);
  });

  it("never imports a user-data client or names a user table", () => {
    expect(source).not.toMatch(/supabase-server|supabase-ssr|createSupabaseAdminClient|SUPABASE_SERVICE_ROLE_KEY/);
    expect(source).not.toMatch(/from\(["']/);

    for (const table of USER_TABLES) expect(source).not.toContain(table);
  });

  it("never renders model text as HTML or markdown", () => {
    // Usage, not mentions: the JSX prop, an innerHTML assignment, or a markdown renderer.
    expect(source).not.toMatch(/dangerouslySetInnerHTML\s*=|\.innerHTML\b|react-markdown|\bmarked\(/);
  });
});
