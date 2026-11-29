// Builds app/lib/untracked-shooting-calibration.ts: per stat mode (Career, Peak,
// Current), the shooting-score percentiles of players whose threes weren't tracked
// (FG/FT score) and of everyone else (their shooting score). See
// app/lib/untracked-shooting.ts.
//
// Reads with the public anon key (the same data the app shows) and writes only that
// one file. Run from the repo root after the player data changes:
//
//   npx jiti scripts/build-untracked-shooting-calibration.ts
//   # Before a profile rebuild is written, with its dry run's career/current values:
//   npx jiti scripts/build-untracked-shooting-calibration.ts --dry-run-file backups/profile-dry-run-<stamp>.json
//
// Pools: every player the app shows that has the mode's stats (Current includes
// retired players, whose current profile is their final season). The Peak pool uses
// the app's two-season peak, which itself depends on the ratings, so the tables are
// rebuilt until the peaks stop changing (at most 10 rounds; a player whose two best
// season pairs rate the same can flip between them without changing the tables).
import { readFileSync, writeFileSync } from "node:fs";
import type { Player, PlayerStatProfile } from "../app/components/court-data";
import { getShootingScores } from "../app/components/player-ratings";
import {
  createPeakContext,
  findTwoSeasonPeak,
  getMaxTeamGamesBySeason,
  type SeasonStatRow,
} from "../app/lib/player-peak";
import { getStatsByMode } from "../app/lib/player-stats";
import type {
  ShootingCalibration,
  ShootingCalibrationMode,
  ShootingCalibrationTable,
} from "../app/lib/untracked-shooting";
import { UNTRACKED_SHOOTING_CALIBRATION } from "../app/lib/untracked-shooting-calibration";

const OUTPUT = "app/lib/untracked-shooting-calibration.ts";
const PAGE = 1000;
const MODES: ShootingCalibrationMode[] = ["career", "peak", "current"];
const TOTALS = ["minutes", "pts", "reb", "ast", "stl", "blk", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"] as const;
const PROFILE_COLUMNS =
  "player_id, profile_type, season_label, games, minutes_per_game, ppg, rpg, apg, spg, bpg, fg_percent, three_percent, ft_percent, three_made_per_game, three_attempts_per_game, free_throw_attempts_per_game";

// Raw PostgREST rows (untyped JSON), mapped to app types below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function readPublicEnv() {
  const env: Record<string, string> = {};

  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY)=(.*)$/);

    if (match) env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }

  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be in .env.local");
  }

  return env;
}

async function fetchAll(table: string, query: string): Promise<Row[]> {
  const env = readPublicEnv();
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const rows: Row[] = [];

  for (let offset = 0; ; offset += PAGE) {
    const response = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}?${query}&order=id&offset=${offset}&limit=${PAGE}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );

    if (!response.ok) throw new Error(`${table}: HTTP ${response.status}`);

    const page = (await response.json()) as Row[];
    rows.push(...page);

    if (page.length < PAGE) return rows;
  }
}

const nullable = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : value == null ? null : Number(value);

function toProfile(row: Row | undefined): PlayerStatProfile | undefined {
  if (!row) return undefined;

  return {
    profileType: row.profile_type,
    seasonLabel: row.season_label ?? null,
    games: nullable(row.games),
    minutesPerGame: nullable(row.minutes_per_game),
    ppg: nullable(row.ppg),
    rpg: nullable(row.rpg),
    apg: nullable(row.apg),
    spg: nullable(row.spg),
    bpg: nullable(row.bpg),
    fgPercent: nullable(row.fg_percent),
    threePercent: nullable(row.three_percent),
    ftPercent: nullable(row.ft_percent),
    threeMadePerGame: nullable(row.three_made_per_game),
    threeAttemptsPerGame: nullable(row.three_attempts_per_game),
    freeThrowAttemptsPerGame: nullable(row.free_throw_attempts_per_game),
  };
}

// Same mapping as app/components/supabase-players.ts (players columns and ratings).
function toPlayer(row: Row, profiles: Row[]): Player {
  const byType = Object.fromEntries(profiles.map((profile) => [profile.profile_type, profile]));

  return {
    id: row.id,
    nbaId: row.nba_id ?? undefined,
    name: row.name,
    team: row.team,
    position: row.position,
    jerseyNumber: row.jersey_number,
    ratings: {
      defense: nullable(row.defense_rating) ?? 70,
      starPower: nullable(row.star_power) ?? 40,
      careerLegacy: nullable(row.career_legacy) ?? 30,
    },
    statProfiles: { career: toProfile(byType.career), current: toProfile(byType.current) },
    stats: {
      games: row.games ?? 0,
      ppg: nullable(row.ppg) ?? 0,
      rpg: nullable(row.rpg),
      apg: nullable(row.apg) ?? 0,
      spg: nullable(row.spg),
      bpg: nullable(row.bpg),
      fgPercent: nullable(row.fg_percent) ?? 0,
      threePercent: nullable(row.three_percent),
      ftPercent: nullable(row.ft_percent) ?? 0,
    },
  };
}

// Points at percentiles 0-100 (linear interpolation between sorted values).
function percentiles(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);

  return Array.from({ length: 101 }, (_, index) => {
    const position = (index / 100) * (sorted.length - 1);
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    const value = sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);

    return Math.round(value * 10_000) / 10_000;
  });
}

type ShootingInput = Parameters<typeof getShootingScores>[0];

function buildTables(statsByMode: Record<ShootingCalibrationMode, ShootingInput[]>) {
  const calibration: ShootingCalibration = {};
  const counts: Record<string, { untracked: number; tracked: number }> = {};

  for (const mode of MODES) {
    const untracked: number[] = [];
    const tracked: number[] = [];

    for (const stats of statsByMode[mode]) {
      const scores = getShootingScores(stats, mode);

      if (scores.threesUntracked) untracked.push(scores.fgFtScore);
      else tracked.push(scores.shootingScore);
    }

    counts[mode] = { untracked: untracked.length, tracked: tracked.length };

    if (untracked.length > 1 && tracked.length > 1) {
      calibration[mode] = { untracked: percentiles(untracked), tracked: percentiles(tracked) };
    }
  }

  return { calibration, counts };
}

async function main() {
  const dryRunFlag = process.argv.indexOf("--dry-run-file");
  const dryRunPath = dryRunFlag >= 0 ? process.argv[dryRunFlag + 1] : null;

  const [playerRows, profileRows, seasonRows] = await Promise.all([
    // The players the app shows (getSupabasePlayers' filters).
    fetchAll(
      "players",
      "select=id,nba_id,name,team,position,jersey_number,games,ppg,rpg,apg,spg,bpg,fg_percent,three_percent,ft_percent,defense_rating,star_power,career_legacy&stats_source=neq.pending_import&ppg=gt.0&fallback_image=not.is.null",
    ),
    fetchAll("player_stat_profiles", `select=id,${PROFILE_COLUMNS.replace(/ /g, "")}&profile_type=in.(career,current)`),
    fetchAll("player_season_stats", `select=id,player_id,season,team,games,${TOTALS.join(",")}`),
  ]);

  const profilesByPlayer = new Map<number, Row[]>();

  for (const profile of profileRows) {
    profilesByPlayer.set(profile.player_id, [...(profilesByPlayer.get(profile.player_id) ?? []), profile]);
  }

  let players = playerRows.map((row) => toPlayer(row, profilesByPlayer.get(row.id) ?? []));

  if (dryRunPath) {
    // The dry run's rebuilt players columns and career/current profiles.
    const after = new Map<number, Row>(
      JSON.parse(readFileSync(dryRunPath, "utf8")).players.map((entry: Row) => [entry.id, entry.after]),
    );

    players = players.map((player) => {
      const rebuilt = after.get(player.id);

      if (!rebuilt) return player;

      const columns = rebuilt.players;

      return {
        ...player,
        stats: {
          games: columns.games ?? 0,
          ppg: columns.ppg ?? 0,
          rpg: columns.rpg,
          apg: columns.apg ?? 0,
          spg: columns.spg,
          bpg: columns.bpg,
          fgPercent: columns.fg_percent ?? 0,
          threePercent: columns.three_percent,
          ftPercent: columns.ft_percent ?? 0,
        },
        statProfiles: { career: toProfile(rebuilt.career), current: toProfile(rebuilt.current) },
      };
    });
  }

  const rowsByPlayer = new Map<number, SeasonStatRow[]>();
  const allRows: SeasonStatRow[] = [];

  for (const row of seasonRows) {
    const seasonRow: SeasonStatRow = {
      season: row.season,
      team: row.team,
      games: row.games,
      ...Object.fromEntries(TOTALS.map((key) => [key, nullable(row[key])])),
    };

    allRows.push(seasonRow);
    rowsByPlayer.set(row.player_id, [...(rowsByPlayer.get(row.player_id) ?? []), seasonRow]);
  }

  const context = createPeakContext(getMaxTeamGamesBySeason(allRows));
  const careerStats = players.map((player) => getStatsByMode(player, "career"));
  const currentStats = players
    .filter((player) => player.statProfiles?.current)
    .map((player) => getStatsByMode(player, "current"));

  // Start from no calibration; rebuild until the peaks (chosen by rating) settle.
  for (const mode of MODES) delete UNTRACKED_SHOOTING_CALIBRATION[mode];

  let previousLabels = "";
  let result = buildTables({ career: careerStats, peak: [], current: currentStats });

  for (let round = 1; round <= 10; round += 1) {
    Object.assign(UNTRACKED_SHOOTING_CALIBRATION, result.calibration);

    const peaks = players
      .map((player) => findTwoSeasonPeak(player, rowsByPlayer.get(player.id) ?? [], context))
      .filter((peak): peak is PlayerStatProfile => peak !== null);
    const labelList = peaks.map((peak) => peak.seasonLabel ?? "");
    const labels = labelList.join("|");
    const changed = previousLabels
      ? labelList.filter((label, index) => label !== previousLabels.split("|")[index]).length
      : labelList.length;

    result = buildTables({
      career: careerStats,
      peak: peaks,
      current: currentStats,
    });

    console.log(`-- round ${round}: ${peaks.length} peaks, ${changed} changed`);

    if (labels === previousLabels) break;

    previousLabels = labels;
  }

  const table = (mode: ShootingCalibrationMode, value: ShootingCalibrationTable | undefined) =>
    value
      ? `  ${mode}: {\n    untracked: [${value.untracked.join(", ")}],\n    tracked: [${value.tracked.join(", ")}],\n  },\n`
      : "";

  writeFileSync(
    OUTPUT,
    `// Generated by scripts/build-untracked-shooting-calibration.ts. Do not edit by hand.\n` +
      `// Source: ${dryRunPath ? `database + ${dryRunPath.replace(/\\/g, "/")}` : "database"}, ${new Date().toISOString().slice(0, 10)}.\n` +
      `// Players per mode (untracked / tracked): ${MODES.map((mode) => `${mode} ${result.counts[mode].untracked} / ${result.counts[mode].tracked}`).join(", ")}.\n` +
      `import type { ShootingCalibration } from "./untracked-shooting";\n\n` +
      `export const UNTRACKED_SHOOTING_CALIBRATION: ShootingCalibration = {\n` +
      MODES.map((mode) => table(mode, result.calibration[mode])).join("") +
      `};\n`,
  );

  for (const mode of MODES) {
    const value = result.calibration[mode];
    console.log(
      `-- ${mode}: ${result.counts[mode].untracked} untracked, ${result.counts[mode].tracked} tracked` +
        (value ? `; median ${value.untracked[50]} -> ${value.tracked[50]}, 95th ${value.untracked[95]} -> ${value.tracked[95]}` : "; no table"),
    );
  }

  console.log(`-- Wrote ${OUTPUT}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
