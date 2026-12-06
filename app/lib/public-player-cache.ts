// The public player data caches (unstable_cache) keep an entry for the life of the
// deployment: the data changes only with the weekly import, which redeploys, and the
// keys below are per deployment, so each deploy reads fresh data once.
// No time-based revalidation: player pages are built at deploy and never regenerate
// (revalidate = false), and a numeric revalidate here would make every page that reads
// these caches regenerate on that schedule.
// Cache functions must never store the built-in fallback players: they throw instead,
// so nothing is stored and the next call tries again.
export const publicPlayerCacheOptions = {
  revalidate: false as const,
  tags: ["statcourt-public-players"],
};

// Key parts for those caches, scoped to the deployment. Vercel's data cache outlives
// deployments, so without this the build the weekly import triggers could reuse
// entries from before the import and ship old data. Each deployment (and its
// prerendered pages) reads fresh data once, then keeps it.
const DEPLOYMENT_SCOPE = process.env.VERCEL_DEPLOYMENT_ID ?? "local";

export function publicPlayerCacheKey(name: string) {
  return [name, DEPLOYMENT_SCOPE];
}
