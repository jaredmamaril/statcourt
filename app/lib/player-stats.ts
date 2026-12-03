import type {
  Player,
  PlayerStatProfile,
  StatMode,
} from "../components/court-data";

// One player's stats for a stat mode (Career, Peak or Current), from one source:
// the mode's stat profile, else the career profile, else the players columns
// (player.stats, e.g. the built-in fallback players). Fields are never mixed across
// sources, so a stat the NBA didn't track yet stays null instead of being filled in
// from another profile:
// - steals and blocks before 1973-74, threes before 1979-80, rebounds before 1950-51.
// Show null as UNTRACKED_STAT ("—"); calculations decide what null means for them.
export type ModeStats = {
  games: number | null;
  minutesPerGame: number | null;
  ppg: number | null;
  rpg: number | null;
  apg: number | null;
  spg: number | null;
  bpg: number | null;
  fgPercent: number | null;
  threePercent: number | null;
  ftPercent: number | null;
  threeMadePerGame: number | null;
  threeAttemptsPerGame: number | null;
  freeThrowAttemptsPerGame: number | null;
  // Era-relative three-point volume (PlayerStatProfile); null when not computed.
  threePointVolumeIndex: number | null;
};

export const UNTRACKED_STAT = "—";
// What screen readers hear instead of "—".
export const UNTRACKED_STAT_LABEL = "not tracked";

function toStat(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

// The stat profile a mode reads: Peak and Current fall back to Career.
export function getStatProfile(
  player: Pick<Player, "statProfiles">,
  statMode: StatMode,
): PlayerStatProfile | undefined {
  const profiles = player.statProfiles;

  if (statMode === "peak") return profiles?.peak ?? profiles?.career;
  if (statMode === "current") return profiles?.current ?? profiles?.career;

  return profiles?.career;
}

// The stat mode behind a rating tab: Peak and Current overall read their profiles,
// every other rating the career one.
export function getStatModeForRating(category: string): StatMode {
  if (category === "peakOverall") return "peak";
  if (category === "currentOverall") return "current";

  return "career";
}

export function getStatsByMode(
  player: Pick<Player, "stats" | "statProfiles">,
  statMode: StatMode,
): ModeStats {
  const source: Partial<Record<keyof ModeStats, number | null>> =
    getStatProfile(player, statMode) ?? player.stats;

  return {
    games: toStat(source.games),
    minutesPerGame: toStat(source.minutesPerGame),
    ppg: toStat(source.ppg),
    rpg: toStat(source.rpg),
    apg: toStat(source.apg),
    spg: toStat(source.spg),
    bpg: toStat(source.bpg),
    fgPercent: toStat(source.fgPercent),
    threePercent: toStat(source.threePercent),
    ftPercent: toStat(source.ftPercent),
    threeMadePerGame: toStat(source.threeMadePerGame),
    threeAttemptsPerGame: toStat(source.threeAttemptsPerGame),
    freeThrowAttemptsPerGame: toStat(source.freeThrowAttemptsPerGame),
    threePointVolumeIndex: toStat(source.threePointVolumeIndex),
  };
}

// The same stats with untracked ones as 0, for rules that only ask "is this stat
// high enough?" (archetypes, traits, radar shapes): an untracked stat never qualifies,
// which is how those rules have always treated it.
export function untrackedAsZero(stats: ModeStats) {
  return Object.fromEntries(
    Object.entries(stats).map(([key, value]) => [key, value ?? 0]),
  ) as { [Key in keyof ModeStats]: number };
}

// "22.5", or "—" for a stat that wasn't tracked.
export function formatStat(value: number | null | undefined, digits = 1) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(digits)
    : UNTRACKED_STAT;
}
