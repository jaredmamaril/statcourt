// The public player data the app shows, loaded for dev scripts (jiti, outside Next):
// the same tables the app reads, with the public anon key from .env.local, mapped like
// app/components/supabase-players.ts. Reads only; writes nothing.
import { readFileSync } from "node:fs";
import type { Player, PlayerStatProfile } from "../app/components/court-data";
import type { SeasonStatRow } from "../app/lib/player-peak";

const PAGE = 1000;
const TOTALS = ["minutes", "pts", "reb", "ast", "stl", "blk", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta"] as const;
const PROFILE_COLUMNS =
  "player_id,profile_type,season_label,games,minutes_per_game,ppg,rpg,apg,spg,bpg,fg_percent,three_percent,ft_percent,three_made_per_game,three_attempts_per_game,free_throw_attempts_per_game,three_point_volume_index";

// Raw PostgREST rows (untyped JSON), mapped to app types below.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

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

async function fetchAll(table: string, query: string, order = "id"): Promise<Row[]> {
  const env = readPublicEnv();
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const rows: Row[] = [];

  for (let offset = 0; ; offset += PAGE) {
    const response = await fetch(
      `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}?${query}&order=${order}&offset=${offset}&limit=${PAGE}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
    );

    if (!response.ok) throw new Error(`${table}: HTTP ${response.status}`);

    const page = (await response.json()) as Row[];
    rows.push(...page);

    if (page.length < PAGE) return rows;
  }
}

export const nullable = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : value == null ? null : Number(value);

export function toProfile(row: Row | undefined): PlayerStatProfile | undefined {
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
    threePointVolumeIndex: nullable(row.three_point_volume_index),
  };
}

// Same mapping as app/components/supabase-players.ts (players columns and ratings).
function toPlayer(row: Row, profiles: Row[], roster: Row | undefined): Player {
  const byType = Object.fromEntries(profiles.map((profile) => [profile.profile_type, profile]));
  const status = roster?.roster_status == null ? null : String(roster.roster_status);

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
    rosterStatus: status === "1" ? "active" : status === "0" ? "inactive" : null,
    rosterStatusImportedAt: roster?.imported_at ?? null,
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

// The dry run's rebuilt players columns and career/current profiles
// (calculate-player-stat-profiles.py --dry-run), for checks before a rebuild is written.
function applyDryRun(players: Player[], dryRunPath: string) {
  const after = new Map<number, Row>(
    JSON.parse(readFileSync(dryRunPath, "utf8")).players.map((entry: Row) => [entry.id, entry.after]),
  );

  return players.map((player) => {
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

export async function loadPublicPlayerData({ dryRunPath }: { dryRunPath?: string | null } = {}) {
  const [playerRows, profileRows, seasonRows, rosterRows] = await Promise.all([
    // The players the app shows (getSupabasePlayers' filters).
    fetchAll(
      "players",
      "select=id,nba_id,name,team,position,jersey_number,games,ppg,rpg,apg,spg,bpg,fg_percent,three_percent,ft_percent,defense_rating,star_power,career_legacy&stats_source=neq.pending_import&ppg=gt.0&fallback_image=not.is.null",
    ),
    fetchAll("player_stat_profiles", `select=id,${PROFILE_COLUMNS}&profile_type=in.(career,current)`),
    fetchAll("player_season_stats", `select=id,player_id,season,team,games,${TOTALS.join(",")}`),
    fetchAll("player_directory", "select=nba_id,roster_status,imported_at", "nba_id"),
  ]);

  const profilesByPlayer = new Map<number, Row[]>();

  for (const profile of profileRows) {
    profilesByPlayer.set(profile.player_id, [...(profilesByPlayer.get(profile.player_id) ?? []), profile]);
  }

  const rosterByNbaId = new Map<number, Row>(rosterRows.map((row) => [row.nba_id, row]));
  let players = playerRows.map((row) =>
    toPlayer(row, profilesByPlayer.get(row.id) ?? [], rosterByNbaId.get(row.nba_id)),
  );

  if (dryRunPath) players = applyDryRun(players, dryRunPath);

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

  return { players, rowsByPlayer, allRows };
}
