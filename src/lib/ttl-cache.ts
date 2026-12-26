import "server-only";

type Entry = { at: number; value: Promise<unknown> };
const store = new Map<string, Entry>();

/**
 * Keeps public reference data in this server's memory for a short time. Visitors who arrive
 * together share one database call, and a failed call is never kept.
 */
export function ttlCache<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value as Promise<T>;
  const value = load();
  const entry = { at: Date.now(), value };
  store.set(key, entry);
  value.catch(() => { if (store.get(key) === entry) store.delete(key); });
  return value;
}

/** Forget entries after staff change the data behind them. */
export function forget(prefix: string) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
