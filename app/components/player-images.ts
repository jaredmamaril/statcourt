import type { Player } from "./court-data";

// NBA CDN headshot sizes. Both are served as-is (PlayerImage is unoptimized), so
// headshots never use Vercel Image Optimization transformations.
// - small (260x190): lists, rows, pickers and small cards.
// - large (1040x760): where a headshot is shown large (the player page and the player
//   card), so it stays sharp there.
const NBA_HEADSHOT_SIZES = { small: "260x190", large: "1040x760" } as const;

export type HeadshotSize = keyof typeof NBA_HEADSHOT_SIZES;

export function getNbaHeadshotUrl(nbaId: number | string, size: HeadshotSize = "small") {
  return `https://cdn.nba.com/headshots/nba/latest/${NBA_HEADSHOT_SIZES[size]}/${nbaId}.png`;
}

export function getPlayerHeadshot(player: Player, size: HeadshotSize = "small") {
  if (!player.nbaId) return player.fallbackImage ?? "/blank-player.svg";

  return getNbaHeadshotUrl(player.nbaId, size);
}

export function getPlayerFallbackHeadshot(player: Player) {
  return player.fallbackImage ?? "/blank-player.svg";
}
