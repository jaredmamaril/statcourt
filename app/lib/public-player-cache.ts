// The public player data caches (unstable_cache): one day, since the data updates
// weekly. Player pages are static and regenerate daily, and a static page regenerates
// at least as often as the shortest cache it reads, so these must not be shorter.
// Cache functions must never store the built-in fallback players: they throw instead
// (no entry is stored, and a failed background refresh keeps the last good entry).
export const PUBLIC_PLAYER_DATA_REVALIDATE_SECONDS = 86400;

export const publicPlayerCacheOptions = {
  revalidate: PUBLIC_PLAYER_DATA_REVALIDATE_SECONDS,
  tags: ["statcourt-public-players"],
};

// Key parts for those caches, scoped to the deployment. Vercel's data cache outlives
// deployments, so without this the build the weekly import triggers could reuse
// entries from before the import and ship day-old data. Each deployment (and its
// prerendered pages) reads fresh data once, then caches it for a day.
const DEPLOYMENT_SCOPE = process.env.VERCEL_DEPLOYMENT_ID ?? "local";

export function publicPlayerCacheKey(name: string) {
  return [name, DEPLOYMENT_SCOPE];
}
