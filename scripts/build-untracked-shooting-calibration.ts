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
import { writeFileSync } from "node:fs";
import type { PlayerStatProfile } from "../app/components/court-data";
import { getShootingScores } from "../app/components/player-ratings";
import { createPeakContext, findTwoSeasonPeak, getMaxTeamGamesBySeason } from "../app/lib/player-peak";
import { getStatsByMode } from "../app/lib/player-stats";
import type {
  ShootingCalibration,
  ShootingCalibrationMode,
  ShootingCalibrationTable,
} from "../app/lib/untracked-shooting";
import { UNTRACKED_SHOOTING_CALIBRATION } from "../app/lib/untracked-shooting-calibration";
import { loadPublicPlayerData } from "./public-player-data";

const OUTPUT = "app/lib/untracked-shooting-calibration.ts";
const MODES: ShootingCalibrationMode[] = ["career", "peak", "current"];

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

  const { players, rowsByPlayer, allRows } = await loadPublicPlayerData({ dryRunPath });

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
