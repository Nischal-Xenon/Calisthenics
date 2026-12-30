/**
 * Small async helpers used to keep the app's start-up path from ever
 * blocking forever.
 *
 * The rule the whole app follows: **local first, network best-effort**.
 * A Supabase call that hangs (no signal, captive portal, a query on a table
 * that does not exist yet) must never keep the UI on the splash screen, so
 * every network round-trip during hydration is wrapped in a timeout.
 */

/**
 * Resolves `promise`, or resolves with `fallback` after `ms` milliseconds.
 *
 * The underlying promise is *not* cancelled — it is simply abandoned. That
 * is deliberate: Supabase's fetch cannot always be aborted cleanly, and an
 * abandoned promise is harmless as long as its result is ignored.
 */
export function withTimeout<T>(
  promise: PromiseLike<unknown>,
  ms: number,
  fallback: T
): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, ms);

    Promise.resolve(promise).then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value as T);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback);
      }
    );
  });
}

/** The default timeout used for Supabase reads during start-up. */
export const DEFAULT_NETWORK_TIMEOUT_MS = 8000;
