/**
 * Keeps the result of load() for ttlMs, and lets requests that arrive together share one load.
 * However many people have the page open, the database does the same small amount of work.
 */
export function cached(ttlMs, load, now = Date.now) {
  let value, expires = -Infinity, pending = null;
  return () => {
    if (now() < expires) return Promise.resolve(value);
    pending ??= load()
      .then((result) => {
        value = result;
        expires = now() + ttlMs;
        return result;
      })
      .finally(() => { pending = null; });
    return pending;
  };
}
