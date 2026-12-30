/**
 * Minimal ambient declarations for the Bun APIs used by the project's smoke
 * test scripts. The app itself never imports Bun — only the `scripts/`
 * helpers do, and they run under Bun, not Metro.
 */
declare module 'bun:test' {
  export const mock: {
    (path: string, factory: () => unknown): { restore: () => void };
    module(path: string, factory: () => unknown): { restore: () => void };
  };
}
