/** Bounded per-instance cache with single-flight loading. Failed loads are not cached. */
export function createRequestCache<T>(options: {
  ttlMs: number;
  maxEntries: number;
  maxPending: number;
  cacheable: (value: T) => boolean;
  now?: () => number;
}) {
  const { ttlMs, maxEntries, maxPending, cacheable, now = Date.now } = options;
  const entries = new Map<string, { at: number; value: T }>();
  const pending = new Map<string, Promise<T>>();

  function get(key: string): T | undefined {
    const hit = entries.get(key);
    if (!hit) return undefined;
    if (now() - hit.at >= ttlMs) {
      entries.delete(key);
      return undefined;
    }
    return hit.value;
  }

  function load(key: string, loader: () => Promise<T>): Promise<T> | null {
    const hit = get(key);
    if (hit !== undefined) return Promise.resolve(hit);
    const active = pending.get(key);
    if (active) return active;
    if (pending.size >= maxPending) return null;
    const promise = Promise.resolve()
      .then(loader)
      .then((value) => {
        if (cacheable(value)) {
          if (entries.size >= maxEntries) entries.delete(entries.keys().next().value as string);
          entries.set(key, { at: now(), value });
        }
        return value;
      })
      .finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }

  return { get, load };
}
