import type { PlayerStatProfileMode } from "../components/player-ratings";
import type { ModeStats } from "./player-stats";

// The shooting rating: one formula for the shooting rankings, the player pages and the
// /players "Best Shooter", so they can't disagree.
//
// Score (0-100): 50% three-point accuracy + 25% free-throw accuracy + 25% era-relative
// three-point volume, each scaled between a floor and a ceiling:
// - 3P%: 30 -> 45.
// - FT%: 70 -> 92.
// - Volume: threePointVolumeIndex (three-point attempts / an average player's over the
//   same seasons and games; 1.0 = league average for the era): 0.5 -> 3.5. Raw attempts
//   per game mostly measure the era (0.65 a game in 1989-90, 3.5 in 2024-25).
// Without a volume index (not computed yet), the two accuracy parts keep their weights
// relative to each other.
//
// Only a real sample is rated: enough games and minutes, and enough three-point and
// free-throw attempts in total, so a 10-for-15 career from three can't qualify. In
// Current mode the floors scale with the season's progress, like the Current Season
// rule: by the most games any team has played, out of 82 (seasonTeamGames).
// Players whose threes weren't tracked (before 1979-80) aren't rated.

export type ShootingSample = {
  games: number;
  minutesPerGame: number;
  threeAttempts: number;
  freeThrowAttempts: number;
};

export const SHOOTING_SAMPLE: Record<PlayerStatProfileMode, ShootingSample> = {
  career: { games: 250, minutesPerGame: 12, threeAttempts: 1000, freeThrowAttempts: 500 },
  // Two seasons.
  peak: { games: 120, minutesPerGame: 18, threeAttempts: 400, freeThrowAttempts: 200 },
  // A full season; scaled while the season is in progress (getShootingSample).
  current: { games: 25, minutesPerGame: 15, threeAttempts: 100, freeThrowAttempts: 50 },
};

const FULL_SEASON_TEAM_GAMES = 82;

// The mode's floors; in Current mode, scaled by the season's progress (seasonTeamGames
// out of 82), e.g. 20 team games -> 7 games, 25 threes and 13 free throws.
export function getShootingSample(
  mode: PlayerStatProfileMode,
  seasonTeamGames?: number | null,
): ShootingSample {
  const sample = SHOOTING_SAMPLE[mode];

  if (mode !== "current" || seasonTeamGames == null) return sample;

  const progress = Math.max(0, Math.min(1, seasonTeamGames / FULL_SEASON_TEAM_GAMES));

  return {
    games: Math.max(1, Math.ceil(sample.games * progress)),
    minutesPerGame: sample.minutesPerGame,
    threeAttempts: Math.ceil(sample.threeAttempts * progress),
    freeThrowAttempts: Math.ceil(sample.freeThrowAttempts * progress),
  };
}

const WEIGHTS = { three: 0.5, freeThrow: 0.25, volume: 0.25 } as const;
const SCALES = {
  three: [30, 45],
  freeThrow: [70, 92],
  volume: [0.5, 3.5],
} as const;

type ShootingStats = Pick<
  ModeStats,
  | "games"
  | "minutesPerGame"
  | "threePercent"
  | "ftPercent"
  | "threeAttemptsPerGame"
  | "freeThrowAttemptsPerGame"
  | "threePointVolumeIndex"
>;

function scale(value: number, [low, high]: readonly [number, number]) {
  return Math.max(0, Math.min(1, (value - low) / (high - low))) * 100;
}

// Total attempts from the per-game rate and games. For a career that began before
// 1979-80 this slightly overstates three-point attempts (the rate covers tracked
// games only), which only matters right at the floor.
function totalAttempts(perGame: number | null, games: number) {
  return perGame === null ? 0 : perGame * games;
}

export function hasShootingSample(
  stats: ShootingStats,
  mode: PlayerStatProfileMode,
  seasonTeamGames?: number | null,
) {
  const sample = getShootingSample(mode, seasonTeamGames);
  const games = stats.games ?? 0;

  if (stats.threePercent === null || stats.ftPercent === null) return false;
  if (games < sample.games) return false;
  if (stats.minutesPerGame !== null && stats.minutesPerGame < sample.minutesPerGame) return false;

  return (
    totalAttempts(stats.threeAttemptsPerGame, games) >= sample.threeAttempts &&
    totalAttempts(stats.freeThrowAttemptsPerGame, games) >= sample.freeThrowAttempts
  );
}

// 0-100 before the rating scale; null when the stats aren't a real sample.
export function getShootingScore(
  stats: ShootingStats,
  mode: PlayerStatProfileMode,
  seasonTeamGames?: number | null,
) {
  if (!hasShootingSample(stats, mode, seasonTeamGames)) return null;

  const three = scale(stats.threePercent ?? 0, SCALES.three);
  const freeThrow = scale(stats.ftPercent ?? 0, SCALES.freeThrow);

  if (stats.threePointVolumeIndex === null) {
    return (three * WEIGHTS.three + freeThrow * WEIGHTS.freeThrow) / (WEIGHTS.three + WEIGHTS.freeThrow);
  }

  return (
    three * WEIGHTS.three +
    freeThrow * WEIGHTS.freeThrow +
    scale(stats.threePointVolumeIndex, SCALES.volume) * WEIGHTS.volume
  );
}

// The shooting rating (50-100 like the other category ratings), or 0 when unrated.
export function getShootingRating(
  stats: ShootingStats,
  mode: PlayerStatProfileMode,
  seasonTeamGames?: number | null,
) {
  const score = getShootingScore(stats, mode, seasonTeamGames);

  return score === null ? 0 : Math.max(0, Math.min(100, 50 + score * 0.5));
}
