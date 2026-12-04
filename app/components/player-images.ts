import type { Player } from "./court-data";

// The NBA CDN's smallest headshot. Served as-is (PlayerImage is unoptimized), so
// headshots never use Vercel Image Optimization transformations.
export function getNbaHeadshotUrl(nbaId: number | string) {
  return `https://cdn.nba.com/headshots/nba/latest/260x190/${nbaId}.png`;
}

export function getPlayerHeadshot(player: Player) {
  if (!player.nbaId) return player.fallbackImage ?? "/blank-player.svg";

  return getNbaHeadshotUrl(player.nbaId);
}

export function getPlayerFallbackHeadshot(player: Player) {
  return player.fallbackImage ?? "/blank-player.svg";
}
