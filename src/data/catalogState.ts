import { Exercise } from './exerciseTypes';
import type { CachedAssignedSession } from './exerciseStore.types';
/**
 * The shared state of the hybrid exercise catalog.
 *
 * It lives in its own dependency-free module so that both
 * `src/data/exercises.ts` (the read helpers used by the DAG and the session
 * engine) and `src/data/exerciseStore.ts` (the writer that talks to Supabase)
 * can reach it without an import cycle or an import-order dependency.
 */

export type CatalogSource = 'server' | 'cache' | 'local';

export interface CatalogState {
  /** The catalog currently in use. */
  exercises: Exercise[];
  /** Where the catalog came from. */
  source: CatalogSource;
  /** The athlete's cached assigned exercises (the offline workout cache). */
  assigned: Exercise[];
  /**
   * The cached workout session: the warm-up / main split plus the date it was
   * cached for. `null` when nothing has been cached yet.
   */
  cachedSession: CachedAssignedSession | null;
  /** True once the store has read from disk. */
  hydrated: boolean;
  /** Timestamp of the last successful server refresh. */
  updatedAt: string | null;
  /**
   * Why the last server refresh failed, if it did:
   * - `unreachable` — the server could not be reached.
   * - `missing` — the server is up but the `exercises` table does not exist.
   */
  catalogIssue: 'unreachable' | 'missing' | null;
}

export const catalogState: CatalogState = {
  exercises: [],
  source: 'local',
  assigned: [],
  cachedSession: null,
  hydrated: false,
  updatedAt: null,
  catalogIssue: null,
};

/** Reads the shared catalog state. */
export function getCatalogState(): CatalogState {
  return catalogState;
}

/** Merges a patch into the shared catalog state. */
export function patchCatalogState(patch: Partial<CatalogState>): CatalogState {
  Object.assign(catalogState, patch);
  return catalogState;
}
