import { Exercise } from './exerciseTypes';

/**
 * The shape of the offline "assigned workout" cache.
 *
 * Only the athlete's **currently assigned** exercises are stored: today's
 * warm-up block, the active main DAG frontier and their joint-friendly
 * alternatives. Nothing else from the catalog is ever written to disk.
 *
 * The assignment entries (kind + targets) are cached alongside the exercise
 * rows so the very same workout can be replayed offline.
 */

/** A single assigned exercise with the targets it was given. */
export interface CachedAssignedEntry {
  exercise: Exercise;
  kind: 'warmup' | 'main';
  targetSets: number;
  targetReps: number | null;
  targetHoldSeconds: number | null;
  xp: number;
}

/** The persisted offline cache. */
export interface CachedAssignedSession {
  /** The local day the assignment was computed for. */
  dateKey: string;
  /** The assignment itself (warm-up + main). */
  entries: CachedAssignedEntry[];
  /** Joint-friendly alternatives of the assigned exercises. */
  alternatives: Exercise[];
}
