// Concurrent calls with the same arguments share one pending promise. unstable_cache
// doesn't do this: on a cold cache (a new build, or an entry expiring) every page being
// rendered at once would start its own load. Used on the shared public player caches so
// a build of ~4,600 pages loads every player once per build worker, not once per page.
// Arguments must be JSON-serializable.
//
// reuseForMs also keeps a settled result for that long (when reuseIf allows), so pages
// rendered back to back share one result instead of each rebuilding it from the cache
// entries (several MB of player data per page otherwise). The cache behind fn decides
// freshness; this adds at most reuseForMs to it.
type ShareOptions<Result> = {
  reuseForMs?: number;
  reuseIf?: (result: Result) => boolean;
};

export function shareInFlight<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result>,
  { reuseForMs = 0, reuseIf = () => true }: ShareOptions<Result> = {},
): (...args: Args) => Promise<Result> {
  const pending = new Map<string, Promise<Result>>();

  return (...args: Args) => {
    const key = JSON.stringify(args);
    let promise = pending.get(key);

    if (!promise) {
      const forget = () => {
        if (pending.get(key) === promise) pending.delete(key);
      };

      promise = fn(...args);
      pending.set(key, promise);
      promise.then(
        (result) => {
          if (reuseForMs > 0 && reuseIf(result)) setTimeout(forget, reuseForMs).unref?.();
          else forget();
        },
        forget,
      );
    }

    return promise;
  };
}
