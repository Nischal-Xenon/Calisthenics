/**
 * The exercise catalog *accessors*.
 *
 * The canonical exercise database lives in Supabase (`public.exercises`) and
 * is reached through `src/data/exerciseStore.ts`. This module only holds the
 * types and the accessors around the **active** catalog — the server copy
 * when it is loaded, and a tiny bundled starter subset otherwise.
 *
 * The full database is deliberately NOT bundled with the app; it is fetched
 * from the server and cached per athlete.
 *
 * App screens should never import this module for catalog access — use
 * `src/data/exerciseStore.ts` instead.
 */

export * from './exerciseTypes';

import { Exercise, ExerciseDatabase } from './exerciseTypes';
import { catalogState } from './catalogState';
import { STARTER_EXERCISES } from './starterCatalog';

/**
 * The bundled starter subset. It is only used when the server catalog has
 * not been loaded yet (Local Preview, first launch before the first sync, or
 * a dropped connection).
 */
export const FALLBACK_EXERCISES: Exercise[] = STARTER_EXERCISES;

/**
 * The bundled starter subset as a database-shaped object. Kept for the
 * scripts that inspect the catalog offline.
 */
export const database: ExerciseDatabase = {
  schema_version: 'starter-subset',
  description: 'Bundled starter subset — the full catalog lives in Supabase.',
  allowed_enums: {
    movement_pattern: [],
    difficulty_tier: [],
    equipment_required: [],
    contraindication_tags: [],
  },
  exercises: STARTER_EXERCISES,
};

/** @deprecated Use `getCatalogExercises()` from `src/data/exerciseStore.ts`. */
export const ALL_EXERCISES: Exercise[] = STARTER_EXERCISES;

/**
 * Every exercise in the active catalog.
 *
 * The catalog itself is owned by `src/data/exerciseStore.ts` (server → cache →
 * bundled fallback). Reading it through this shared state means the DAG and
 * session helpers always work against the live catalog without their logic
 * having to be rewritten.
 */
export function getActiveExercises(): Exercise[] {
  const active = catalogState.exercises;
  return active.length > 0 ? active : FALLBACK_EXERCISES;
}

/** @deprecated Use `getCatalogExercises()` from `src/data/exerciseStore.ts`. */
export function getAllExercises(): Exercise[] {
  return getActiveExercises();
}

/** @deprecated Use `getCatalogExercise()` from `src/data/exerciseStore.ts`. */
export function getExerciseById(id: string): Exercise | undefined {
  return getActiveExercises().find((exercise) => exercise.exercise_id === id);
}

/** @deprecated Use `getCatalogExercisesByPattern()` from the exercise store. */
export function getExercisesByPattern(
  pattern: Exercise['movement_pattern']
): Exercise[] {
  return getActiveExercises()
    .filter((exercise) => exercise.movement_pattern === pattern)
    .sort((a, b) => a.level - b.level);
}

/** @deprecated Use `getCatalogExercisesByEquipment()` from the exercise store. */
export function getExercisesByEquipment(
  equipment: Exercise['equipment_required'][number]
): Exercise[] {
  return ALL_EXERCISES.filter((exercise) => exercise.equipment_required.includes(equipment));
}

/** @deprecated Use `searchCatalog()` from `src/data/exerciseStore.ts`. */
export function searchExercises(query: string): Exercise[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return ALL_EXERCISES;
  return ALL_EXERCISES.filter((exercise) => {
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

/** @deprecated Use `getCatalogPrerequisites()` from the exercise store. */
export function getPrerequisites(exercise: Exercise): Exercise[] {
  return exercise.prerequisite_ids
    .map((id) => getExerciseById(id))
    .filter((value): value is Exercise => Boolean(value));
}

/** @deprecated Use `getCatalogAlternatives()` from the exercise store. */
export function getJointFriendlyAlternatives(exercise: Exercise): Exercise[] {
  return exercise.joint_friendly_alt_ids
    .map((id) => getExerciseById(id))
    .filter((value): value is Exercise => Boolean(value));
}

/**
 * Resolves the safest substitute for an exercise given the user's active pain tags.
 * Prefers the exercise's own joint-friendly alternatives that do not contraindicate
 * any active pain tag, and finally falls back to any pattern-compatible alternative.
 */
export function getJointSafeAlternative(
  exercise: Exercise,
  activePainTags: Exercise['contraindication_tags']
): Exercise | undefined {
  if (activePainTags.length === 0) return undefined;

  const isSafe = (candidate: Exercise) =>
    !candidate.contraindication_tags.some((tag) => activePainTags.includes(tag));

  const alternatives = getJointFriendlyAlternatives(exercise);
  const safeAlternative = alternatives.find(isSafe);
  if (safeAlternative) return safeAlternative;

  return alternatives[0] ?? getExercisesByPattern(exercise.movement_pattern).find(isSafe);
}

export function isContraindicated(
  exercise: Exercise,
  activePainTags: Exercise['contraindication_tags']
): boolean {
  return exercise.contraindication_tags.some((tag) => activePainTags.includes(tag));
}
