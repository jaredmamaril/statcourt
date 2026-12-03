import type Anthropic from "@anthropic-ai/sdk";
import type { AiSearchData } from "./data";
import { getRankings, MAX_REASON_LENGTH, searchPlayers, ToolInputError } from "./tools";

// The single-call fast path. When the model's first call is one search_players or
// get_rankings call marked final: true, that tool's results already answer the search,
// so the server returns its top results with reasons built from the tool's arguments
// and our data, and skips the second model call. Reasons here may hold real numbers:
// they come from StatCourt's database, never from the model.

export const FAST_PATH_TOOLS = ["search_players", "get_rankings"] as const;
const MAX_FAST_RESULTS = 10;

// Searches that need judgment the tool arguments can't express ("players like X",
// comparisons, skills) always take the model path, whatever the model says. A fixed
// pattern on the user's query; never built from model output.
const NEEDS_JUDGMENT =
  /\b(?:like|similar|compare[ds]?|comparison|vs\.?|versus|can\s+shoot|who\s+can)(?=\s|$|[.,!?])/i;

export function needsJudgment(query: string) {
  return NEEDS_JUDGMENT.test(query);
}

export type FastPathItem = { slug: string; name: string; reason: string };

type Args = Record<string, unknown>;
type ResultRow = {
  slug: string;
  name: string;
  rank?: number;
  season?: string;
  stats: Record<string, number | null>;
};

const STAT_LABELS: Record<string, string> = {
  ppg: "PPG",
  rpg: "RPG",
  apg: "APG",
  spg: "SPG",
  bpg: "BPG",
  fgPercent: "FG%",
  threePercent: "3P%",
  ftPercent: "FT%",
  threeAttemptsPerGame: "3PA",
  minutesPerGame: "MPG",
};
const POSITION_GROUPS: Record<string, string> = { G: "guards", F: "forwards", C: "centers" };
const CATEGORY_LABELS: Record<string, string> = {
  overall: "overall",
  scoring: "scoring",
  shooting: "shooting",
  playmaking: "playmaking",
  rebounding: "rebounding",
  defense: "defense",
  efficiency: "efficiency",
  careerLegacy: "career legacy",
  starPower: "star power",
};
const MODE_LABELS: Record<string, string> = { career: "career", peak: "peak", current: "this season" };

const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const integer = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : undefined);

function seasonLabel(startYear: number) {
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

function eraLabel(args: Args) {
  const from = integer(args.seasonFrom);
  const to = integer(args.seasonTo);

  if (from !== undefined && to !== undefined) return ` from ${seasonLabel(from)} to ${seasonLabel(to)}`;
  if (from !== undefined) return ` since ${seasonLabel(from)}`;
  if (to !== undefined) return ` through ${seasonLabel(to)}`;

  return "";
}

function statText(key: string, value: number | null | undefined) {
  if (value == null) return null;

  const label = STAT_LABELS[key] ?? key;

  return label.endsWith("%") ? `${value.toFixed(1)}% ${label.replace("%", "")}` : `${value.toFixed(1)} ${label}`;
}

// The longest version that fits; drops the ranking clause first.
function fit(main: string | null, rank: string) {
  const full = main ? `${main} · ${rank}` : rank;

  if (full.length <= MAX_REASON_LENGTH) return full;
  if (main && main.length <= MAX_REASON_LENGTH) return main;

  return full.slice(0, MAX_REASON_LENGTH);
}

export function searchReason(args: Args, row: ResultRow, rank: number) {
  const bySeason = args.seasonFrom !== undefined || args.seasonTo !== undefined;
  const sortBy = text(args.sortBy) ?? "overall";
  const minimums = args.minimums && typeof args.minimums === "object" ? Object.keys(args.minimums) : [];
  // The stat the search is about: the sort, else its first threshold.
  const stat = sortBy !== "overall" ? sortBy : minimums[0];
  const mode = text(args.mode) ?? "career";
  const value = stat ? statText(stat, row.stats[stat]) : null;
  const when = row.season ? `in ${row.season}` : MODE_LABELS[mode];
  const main = value ? `${value} ${when}` : null;
  const ranking = `#${rank}${sortBy === "overall" ? " by overall rating" : ""}${amongGroup(args, bySeason ? eraLabel(args) : "")}`;

  return fit(main, ranking);
}

export function rankingReason(args: Args, row: ResultRow) {
  const category = CATEGORY_LABELS[text(args.category) ?? ""] ?? "overall";
  const mode = text(args.mode) ?? "career";
  const where = mode === "current" ? "this season's" : mode;

  return fit(null, `#${row.rank} in ${where} ${category} rankings${amongGroup(args, "")}`);
}

// " among guards since 2010-11"; " among players since 2010-11" with an era but no
// position; nothing without either ("#2 in career shooting rankings").
function amongGroup(args: Args, era: string) {
  const position = POSITION_GROUPS[text(args.position) ?? ""];

  if (position) return ` among ${position}${era}`;

  return era ? ` among players${era}` : "";
}

// The fast-path answer for the model's first response, or null when it should take the
// model path: not exactly one final search_players/get_rankings call, a query that needs
// judgment, a tool input error, or no results (the model may want to loosen filters).
export async function answerDirectly(
  data: AiSearchData,
  query: string,
  toolUses: readonly Anthropic.ToolUseBlock[],
): Promise<{ results: FastPathItem[]; tool: string } | null> {
  if (toolUses.length !== 1) return null;

  const [call] = toolUses;
  const args = call.input as Args | null;

  if (!(FAST_PATH_TOOLS as readonly string[]).includes(call.name)) return null;
  if (!args || typeof args !== "object" || args.final !== true) return null;
  if (needsJudgment(query)) return null;

  let rows: ResultRow[];

  try {
    const output = call.name === "search_players" ? await searchPlayers(data, args) : await getRankings(data, args);
    rows = output.results as ResultRow[];
  } catch (error) {
    if (error instanceof ToolInputError) return null;

    throw error;
  }

  if (rows.length === 0) return null;

  const limit = Math.min(MAX_FAST_RESULTS, integer(args.limit) ?? MAX_FAST_RESULTS);
  const results = rows.slice(0, Math.max(1, limit)).map((row, index) => ({
    slug: row.slug,
    name: row.name,
    reason: call.name === "search_players" ? searchReason(args, row, index + 1) : rankingReason(args, row),
  }));

  return { results, tool: call.name };
}
