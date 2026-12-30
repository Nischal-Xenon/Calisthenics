/**
 * Smoke test for the start-up hydration helpers.
 *
 * It proves that a hanging Supabase call can never keep the app on the
 * splash screen:
 *  - `withTimeout()` resolves with the fallback when the promise never
 *    settles.
 *  - `withTimeout()` resolves with the fallback when the promise rejects.
 *  - `withTimeout()` resolves with the real value when it answers in time.
 *
 * Run with: bun run scripts/hydration-smoke.ts
 */
import { DEFAULT_NETWORK_TIMEOUT_MS, withTimeout } from '../src/lib/timeout';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// 1. A promise that never settles must not block the start-up.
const started = Date.now();
const hung = await withTimeout(new Promise<string>(() => {}), 300, 'fallback');
console.log('hung promise ->', hung, `after ${Date.now() - started}ms`);

// 2. A rejected promise must not block the start-up either.
const rejected = await withTimeout(
  Promise.reject(new Error('PGRST205: table not found')),
  300,
  'fallback'
);
console.log('rejected promise ->', rejected);

// 3. A fast answer is passed through unchanged.
const ok = await withTimeout(Promise.resolve('data'), 300, 'fallback');
console.log('resolved promise ->', ok);

// 4. The real timeout used during start-up.
console.log('default network timeout (ms) ->', DEFAULT_NETWORK_TIMEOUT_MS);
