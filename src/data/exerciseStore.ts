import {
  Exercise,
  ExerciseAnimation,
  MasteryCriteria,
  FormGuide,
  CommonMistake,
} from './exercises';
import { FALLBACK_EXERCISES, getJointSafeAlternative, isContraindicated } from './exercises';
import {
  CatalogSource,
  CatalogState,
  catalogState,
  getCatalogState,
  patchCatalogState,
} from './catalogState';
import { localStore, readJson, writeJson } from '../lib/storage';
import type { CachedAssignedEntry, CachedAssignedSession } from './exerciseStore.types';
import {
  getSupabase,
  getSupabaseAnonKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from '../lib/supabase';
import { DEFAULT_NETWORK_TIMEOUT_MS, withTimeout } from '../lib/timeout';

/**
 * The hybrid exercise store.
 *
 * The canonical catalog now lives in Supabase (`public.exercises`). The app
 * keeps three tiers:
 *
 * 1. `server` — the catalog fetched from Supabase (the source of truth).
 * 2. `cache`  — the bundled starter subset overlaid with the athlete's
 *    cached assigned exercises (the offline tier).
 * 3. `local`  — the bundled starter subset on its own, used when nothing has
 *    been cached yet.
 *
 * On top of that an **assigned-only cache** (`calisthenics.assignedExercises.v1`)
 * holds exactly what the athlete needs to train today — the warm-up block,
 * the active main frontier and their joint-friendly alternatives — so today's
 * session runs completely offline.
 *
 * Unlocking the *next* level is different: that needs the freshly assigned
 * node from the server, so it is gated behind an online check.
 */

/** AsyncStorage key holding the athlete's currently assigned exercises. */
export const ASSIGNED_EXERCISE_CACHE_KEY = 'calisthenics.assignedExercises.v1';

export type { CatalogSource, CatalogState };
export { getCatalogState };

const EXERCISE_COLUMNS =
  'exercise_id, name, movement_pattern, level, difficulty_tier, base_xp, primary_muscles, secondary_muscles, equipment_required, prerequisite_ids, joint_friendly_alt_ids, contraindication_tags, is_straight_arm_tendon_intensive, age_safe_under_18, mastery_criteria, skip_test_description, form_guide, common_mistakes, animation';

/* ------------------------------------------------------------------ */
/* State                                                                */
/* ------------------------------------------------------------------ */

/** The shared catalog state (see `src/data/catalogState.ts`). */
const state: CatalogState = catalogState;

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeToExerciseStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Why the server catalog could not be loaded, if that is the case.
 *
 * - `missing` — the server is reachable but `public.exercises` does not exist
 *   yet (the v5 migration has not been applied).
 * - `unreachable` — the server could not be reached at all.
 */
export function getCatalogIssue(): CatalogState['catalogIssue'] {
  return state.catalogIssue;
}

/**
 * True when the app runs without Supabase credentials (Local Preview).
 * The UI shows a small "Offline Preview" badge in that case.
 */
export function isOfflinePreview(): boolean {
  return !isSupabaseConfigured;
}

/* ------------------------------------------------------------------ */
/* Catalog provider registration                                      */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Row mapping                                                         */
/* ------------------------------------------------------------------ */

interface ExerciseRow {
  exercise_id: string;
  name: string;
  movement_pattern: Exercise['movement_pattern'];
  level: number;
  difficulty_tier: Exercise['difficulty_tier'];
  base_xp: number;
  primary_muscles: string[] | null;
  secondary_muscles: string[] | null;
  equipment_required: Exercise['equipment_required'] | null;
  prerequisite_ids: string[] | null;
  joint_friendly_alt_ids: string[] | null;
  contraindication_tags: Exercise['contraindication_tags'] | null;
  is_straight_arm_tendon_intensive: boolean | null;
  age_safe_under_18: boolean | null;
  mastery_criteria: MasteryCriteria | null;
  skip_test_description: string | null;
  form_guide: FormGuide | null;
  common_mistakes: CommonMistake[] | null;
  animation: ExerciseAnimation | null;
}

/** Maps a `public.exercises` row onto the app's `Exercise` shape. */
export function rowToExercise(row: ExerciseRow): Exercise {
  const fallback = FALLBACK_EXERCISES.find(
    (exercise) => exercise.exercise_id === row.exercise_id
  );
  return {
    exercise_id: row.exercise_id,
    name: row.name,
    movement_pattern: row.movement_pattern,
    level: row.level,
    difficulty_tier: row.difficulty_tier,
    base_xp: row.base_xp,
    primary_muscles: row.primary_muscles ?? fallback?.primary_muscles ?? [],
    secondary_muscles: row.secondary_muscles ?? fallback?.secondary_muscles ?? [],
    equipment_required: row.equipment_required ?? fallback?.equipment_required ?? [],
    prerequisite_ids: row.prerequisite_ids ?? fallback?.prerequisite_ids ?? [],
    joint_friendly_alt_ids:
      row.joint_friendly_alt_ids ?? fallback?.joint_friendly_alt_ids ?? [],
    contraindication_tags:
      row.contraindication_tags ?? fallback?.contraindication_tags ?? [],
    is_straight_arm_tendon_intensive:
      row.is_straight_arm_tendon_intensive ??
      fallback?.is_straight_arm_tendon_intensive ??
      false,
    age_safe_under_18: row.age_safe_under_18 ?? fallback?.age_safe_under_18 ?? true,
    mastery_criteria:
      row.mastery_criteria ??
      fallback?.mastery_criteria ?? {
        sets: 3,
        reps: 10,
        hold_seconds: null,
        rest_seconds: 60,
        tempo: 'controlled',
      },
    skip_test_description:
      row.skip_test_description ?? fallback?.skip_test_description ?? '',
    form_guide: row.form_guide ?? fallback?.form_guide ?? {
      breathing: 'Breathe steadily.',
      setup_steps: [],
      execution_cues: [],
      muscles_to_feel: '',
      avoid_feeling: '',
    },
    common_mistakes: row.common_mistakes ?? fallback?.common_mistakes ?? [],
    animation: row.animation ?? fallback?.animation ?? fallbackAnimation(),
  };
}

function fallbackAnimation(): ExerciseAnimation {
  return {
    view: 'front',
    prop: 'floor',
    cycle_ms: 2000,
    highlight_joints: [],
    keyframes: [
      { t: 0, shoulder: 0, elbow: 0, wrist: 0, hip: 0, knee: 0 },
      { t: 1, shoulder: 0, elbow: 0, wrist: 0, hip: 0, knee: 0 },
    ],
    mistake_animations: [],
  };
}

/* ------------------------------------------------------------------ */
/* Catalog access                                                      */
/* ------------------------------------------------------------------ */

/** Every exercise the store currently knows about. */
export function getCatalogExercises(): Exercise[] {
  return state.exercises.length > 0 ? state.exercises : FALLBACK_EXERCISES;
}

/** Looks an exercise up in the active catalog. */
export function getCatalogExercise(id: string | null | undefined): Exercise | undefined {
  if (!id) return undefined;
  return getCatalogExercises().find((exercise) => exercise.exercise_id === id);
}

export function getCatalogExercisesByPattern(
  pattern: Exercise['movement_pattern']
): Exercise[] {
  return getCatalogExercises()
    .filter((exercise) => exercise.movement_pattern === pattern)
    .sort((a, b) => a.level - b.level);
}

export function searchCatalog(query: string): Exercise[] {
  const needle = query.trim().toLowerCase();
  const all = getCatalogExercises();
  if (!needle) return all;
  return all.filter((exercise) => {
    const haystack = [
      exercise.name,
      exercise.movement_pattern,
      exercise.difficulty_tier,
      ...exercise.primary_muscles,
      ...exercise.secondary_muscles,
      ...exercise.equipment_required,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function getCatalogPrerequisites(exercise: Exercise): Exercise[] {
  return exercise.prerequisite_ids
    .map((id) => getCatalogExercise(id))
    .filter((value): value is Exercise => Boolean(value));
}

export function getCatalogAlternatives(exercise: Exercise): Exercise[] {
  return exercise.joint_friendly_alt_ids
    .map((id) => getCatalogExercise(id))
    .filter((value): value is Exercise => Boolean(value));
}

export function getCatalogJointSafeAlternative(
  exercise: Exercise,
  activePainTags: Exercise['contraindication_tags']
): Exercise | undefined {
  if (activePainTags.length === 0) return undefined;
  const alternatives = getCatalogAlternatives(exercise);
  const safe = alternatives.find(
    (candidate) => !isContraindicated(candidate, activePainTags)
  );
  if (safe) return safe;
  return (
    alternatives[0] ??
    getCatalogExercisesByPattern(exercise.movement_pattern).find(
      (candidate) => !isContraindicated(candidate, activePainTags)
    )
  );
}

export { getJointSafeAlternative };

/* ------------------------------------------------------------------ */
/* Offline workout cache                                               */
/* ------------------------------------------------------------------ */

/**
 * Persists only the exercises the athlete needs today: the assigned warm-up
 * and main blocks plus their joint-friendly alternatives.
 */
export async function cacheAssignedExercises(
  entries: CachedAssignedEntry[],
  alternatives: Exercise[] = [],
  dateKey = ''
): Promise<void> {
  const unique = new Map<string, Exercise>();
  for (const entry of entries) unique.set(entry.exercise.exercise_id, entry.exercise);
  for (const exercise of alternatives) unique.set(exercise.exercise_id, exercise);

  // Update the in-memory session too, not just the flat `assigned` list, so
  // `getCachedAssignedSession()` never serves a stale/null snapshot before the
  // app is restarted (the write below only touches disk).
  const cachedSession: CachedAssignedSession = { dateKey, entries, alternatives };
  patchCatalogState({
    assigned: Array.from(unique.values()),
    cachedSession,
  });
  emit();
  await writeJson(localStore, ASSIGNED_EXERCISE_CACHE_KEY, cachedSession);
}

/** The cached assigned exercises (empty when nothing has been cached yet). */
export function getCachedAssignedExercises(): Exercise[] {
  return state.assigned;
}

/** The full offline cache, including the warm-up / main split. */
export function getCachedAssignedSession(): CachedAssignedSession | null {
  return state.cachedSession;
}

/* ------------------------------------------------------------------ */
/* Hydration + server sync                                             */
/* ------------------------------------------------------------------ */

let hydration: Promise<CatalogState> | null = null;

/**
 * Reads the assigned cache from disk.
 *
 * The assigned cache is merged into the catalog so today's workout is always
 * available, even with no network and no server catalog.
 */
export function hydrateExerciseStore(): Promise<CatalogState> {
  if (hydration) return hydration;

  hydration = (async () => {
    try {
      return await readAssignedCache();
    } catch {
      // The disk read must never be the reason the app fails to start.
      patchCatalogState({
        exercises: FALLBACK_EXERCISES,
        source: 'local',
        hydrated: true,
      });
      emit();
      return state;
    }
  })();

  return hydration;
}

/**
 * Reads the assigned cache from disk and rebuilds the catalog state.
 */
async function readAssignedCache(): Promise<CatalogState> {
  const raw = await readJson<CachedAssignedSession | Exercise[] | null>(
      localStore,
      ASSIGNED_EXERCISE_CACHE_KEY,
      null
    );

  let entries: CachedAssignedEntry[] = [];
  let alternatives: Exercise[] = [];

  if (Array.isArray(raw)) {
    // Legacy shape: a flat list of assigned exercises.
    entries = raw
      .filter((exercise) => exercise && typeof exercise.exercise_id === 'string')
      .map((exercise) => ({
        exercise,
        kind: 'main' as const,
        targetSets: exercise.mastery_criteria?.sets ?? 3,
        targetReps: exercise.mastery_criteria?.reps ?? null,
        targetHoldSeconds: exercise.mastery_criteria?.hold_seconds ?? null,
        xp: exercise.base_xp ?? 0,
      }));
  } else if (raw && Array.isArray(raw.entries)) {
    entries = raw.entries.filter((entry) => entry?.exercise?.exercise_id);
    alternatives = Array.isArray(raw.alternatives) ? raw.alternatives : [];
  }

  const assignedExercises = [
    ...entries.map((entry) => entry.exercise),
    ...alternatives,
  ].filter((exercise) => exercise && typeof exercise.exercise_id === 'string');

  const merged = new Map<string, Exercise>();
  // The bundled starter subset is the base layer so the app is never empty;
  // the cached assigned exercises overlay it with the athlete's own workout.
  for (const exercise of FALLBACK_EXERCISES) merged.set(exercise.exercise_id, exercise);
  for (const exercise of assignedExercises) merged.set(exercise.exercise_id, exercise);

  const cachedSession: CachedAssignedSession | null =
    entries.length > 0
      ? {
          dateKey: Array.isArray(raw) ? '' : (raw?.dateKey ?? ''),
          entries,
          alternatives,
        }
      : null;

  patchCatalogState({
    assigned: assignedExercises,
    cachedSession,
    exercises: Array.from(merged.values()),
    source: assignedExercises.length > 0 ? 'cache' : 'local',
    hydrated: true,
  });

  emit();
  return state;
}

/**
 * Pulls the canonical catalog from Supabase and stores it as the new
 * snapshot. Returns `false` when the request failed (offline, RLS error, …).
 */
export async function refreshCatalogFromServer(): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;

  try {
    // The catalog table may not exist yet (the v5 migration has not been
    // applied) and the request may never answer on a flaky connection, so
    // the read is time-boxed: a hang must never block start-up.
    const { data, error } = await withTimeout(
      supabase.from('exercises').select(EXERCISE_COLUMNS),
      DEFAULT_NETWORK_TIMEOUT_MS,
      { data: null, error: { code: 'TIMEOUT', message: 'catalog request timed out' } } as {
        data: ExerciseRow[] | null;
        error: { code: string; message: string } | null;
      }
    );

    if (error) {
      // A row-level-security refusal simply means nobody is signed in yet —
      // that is not a connectivity problem.
      if (error.code !== '42501') {
        patchCatalogState({
          catalogIssue: isMissingCatalogError(error) ? 'missing' : 'unreachable',
        });
      }
      return false;
    }
    if (!data || data.length === 0) return false;

    patchCatalogState({ catalogIssue: null });

    const exercises = (data as ExerciseRow[]).map(rowToExercise);
    const merged = new Map<string, Exercise>();
    for (const exercise of FALLBACK_EXERCISES) merged.set(exercise.exercise_id, exercise);
    for (const exercise of exercises) merged.set(exercise.exercise_id, exercise);
    for (const exercise of state.assigned) merged.set(exercise.exercise_id, exercise);

    patchCatalogState({
      exercises: Array.from(merged.values()),
      source: 'server',
      updatedAt: new Date().toISOString(),
    });
    emit();

    return true;
  } catch {
    return false;
  }
}

/** Fetches a specific set of exercises from the server. */
export async function fetchExercisesByIds(ids: string[]): Promise<Exercise[]> {
  const supabase = getSupabase();
  if (!supabase || ids.length === 0) return [];

  const { data, error } = await withTimeout(
    supabase.from('exercises').select(EXERCISE_COLUMNS).in('exercise_id', ids),
    DEFAULT_NETWORK_TIMEOUT_MS,
    { data: null, error: null } as { data: ExerciseRow[] | null; error: null }
  );

  if (error || !data) return [];
  return (data as ExerciseRow[]).map(rowToExercise);
}

/**
 * The node that follows `exerciseId` on the progression path, fetched from
 * the server: the next level is always one of the exercises that list the
 * current one as a prerequisite.
 */
export async function fetchNextLevelFromServer(
  exerciseId: string
): Promise<Exercise | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await withTimeout(
    supabase
      .from('exercises')
      .select(EXERCISE_COLUMNS)
      .contains('prerequisite_ids', [exerciseId])
      .order('level', { ascending: true }),
    DEFAULT_NETWORK_TIMEOUT_MS,
    { data: null, error: { code: 'TIMEOUT', message: 'next level request timed out' } } as {
      data: ExerciseRow[] | null;
      error: { code: string; message: string } | null;
    }
  );

  if (error) {
    // The caller must not silently assume there is no next level — a failed
    // request has to surface as an offline notice.
    if (isMissingCatalogError(error)) {
      throw new CatalogUnavailableError(error.message);
    }
    throw new Error(error.message);
  }
  if (!data || data.length === 0) return null;
  return rowToExercise((data as ExerciseRow[])[0]);
}

/* ------------------------------------------------------------------ */
/* Online gate                                                         */
/* ------------------------------------------------------------------ */

/**
 * True when the server replied but the `exercises` table is not there yet —
 * i.e. the v5 migration has not been applied to the project.
 */
function isMissingCatalogError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  return /could not find the table|does not exist/i.test(error.message ?? '');
}

/**
 * A cheap round-trip to the server, used to gate flows that need a fresh
 * server-side assignment (e.g. "Change Aim").
 *
 * Reachability is checked against the project's REST root, so the check does
 * not depend on the `exercises` table existing yet.
 */
export async function probeServer(): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;

  const url = getSupabaseUrl();
  if (!url) return false;

  try {
    // Any HTTP answer (even a 401) proves the server is reachable. A timeout
    // means the opposite, so the timed-out case must not report success.
    const response = await withTimeout(
      fetch(`${url.replace(/\/+$/, '')}/rest/v1/`, {
        method: 'GET',
        headers: { apikey: getSupabaseAnonKey() ?? '' },
      }),
      DEFAULT_NETWORK_TIMEOUT_MS,
      null
    );
    return response !== null;
  } catch {
    return false;
  }
}

/**
 * The result of a server access check, used to gate the flows that need the
 * server (changing the aim, loading the next level).
 */
export type ServerAccess =
  | { ok: true }
  | { ok: false; reason: 'offline'; message: string; detail?: string }
  | { ok: false; reason: 'catalog-missing'; message: string; detail: string };

/**
 * Checks that the server is reachable *and* that it can serve the exercise
 * catalog, so the UI can explain precisely what is wrong.
 */
export async function checkServerAccess(): Promise<ServerAccess> {
  if (!isSupabaseConfigured) {
    return {
      ok: false,
      reason: 'offline',
      message: OFFLINE_NEXT_LEVEL_MESSAGE,
    };
  }

  const reachable = await probeServer();
  if (!reachable) {
    patchCatalogState({ catalogIssue: 'unreachable' });
    return {
      ok: false,
      reason: 'offline',
      message: OFFLINE_NEXT_LEVEL_MESSAGE,
    };
  }

  // The server answers, but the catalog table may still be missing. Any query
  // error (timeout, network failure, 5xx, missing table) means the server
  // cannot serve the catalog, so it must never be reported as reachable.
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await withTimeout(
      supabase.from('exercises').select('exercise_id').limit(1),
      DEFAULT_NETWORK_TIMEOUT_MS,
      { error: { code: 'TIMEOUT', message: 'catalog probe timed out' } } as {
        error: { code: string; message: string } | null;
      }
    );
    if (error) {
      if (isMissingCatalogError(error)) {
        patchCatalogState({ catalogIssue: 'missing' });
        return {
          ok: false,
          reason: 'catalog-missing',
          message: CATALOG_UNAVAILABLE_MESSAGE,
          detail:
            'The server is reachable but the exercise catalog table is missing. Apply supabase/migrations_v5_exercises.sql and seed it.',
        };
      }

      // Timeout, network failure, 500 or any other query error.
      patchCatalogState({ catalogIssue: 'unreachable' });
      return {
        ok: false,
        reason: 'offline',
        message: OFFLINE_NEXT_LEVEL_MESSAGE,
        detail: error.message,
      };
    }
    patchCatalogState({ catalogIssue: null });
  }

  return { ok: true };
}

export const OFFLINE_NEXT_LEVEL_MESSAGE =
  'Connect to the internet to load your next level.';

/** Shown when the server is reachable but the catalog migration is missing. */
export const CATALOG_UNAVAILABLE_MESSAGE =
  'The exercise catalog is not available on this build yet.';

/** Raised when the server is up but the `exercises` table is missing. */
export class CatalogUnavailableError extends Error {}

export type NextLevelResult =
  | { status: 'ok'; exercise: Exercise | null; source: CatalogSource }
  | { status: 'offline'; message: string; detail?: string }
  | { status: 'error'; message: string; detail?: string };

/**
 * Loads the next level for the athlete.
 *
 * The next level is *never* faked: when the server cannot be reached the
 * current exercise and all logged progress stay untouched and the caller is
 * told to show the offline notice.
 */
export async function loadNextLevel(exerciseId: string): Promise<NextLevelResult> {
  const supabase = getSupabase();

  // Local Preview: this build has no server at all, so the bundled starter
  // catalog is the only source of truth. The UI marks this clearly with the
  // "Offline Preview" badge.
  if (!supabase) {
    const candidate = getCatalogExercises()
      .filter((exercise) => exercise.prerequisite_ids.includes(exerciseId))
      .sort((a, b) => a.level - b.level)[0];
    return { status: 'ok', exercise: candidate ?? null, source: 'local' };
  }

  try {
    const next = await fetchNextLevelFromServer(exerciseId);
    if (next) {
      // Make the freshly loaded node available to the rest of the app.
      const merged = new Map<string, Exercise>();
      for (const exercise of state.exercises) merged.set(exercise.exercise_id, exercise);
      merged.set(next.exercise_id, next);
      patchCatalogState({ exercises: Array.from(merged.values()), source: 'server' });
      emit();
    }
    return { status: 'ok', exercise: next, source: 'server' };
  } catch (error) {
    if (error instanceof CatalogUnavailableError) {
      patchCatalogState({ catalogIssue: 'missing' });
      return {
        status: 'error',
        message: CATALOG_UNAVAILABLE_MESSAGE,
        detail:
          'The server is reachable but the exercise catalog table is missing. Apply supabase/migrations_v5_exercises.sql and seed it.',
      };
    }
    return { status: 'offline', message: OFFLINE_NEXT_LEVEL_MESSAGE };
  }
}
