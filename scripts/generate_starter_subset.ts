/**
 * Generates `src/data/starterCatalog.ts` from `supabase/data/exercises.seed.json`.
 *
 * Run with:  bun run scripts/generate_starter_subset.ts
 *
 * The full exercise database lives in Supabase (`public.exercises`) and is
 * fetched at runtime — it is deliberately **not** part of the JS bundle.
 *
 * What *is* bundled is a tiny starter subset: the root exercise of every
 * movement pattern. It exists so that
 *
 *   * Local Preview (a build without Supabase credentials) still has a
 *     sensible, safe session to offer, and
 *   * the first launch before the first successful sync is not empty.
 *
 * Everything else — including the full progression graph — arrives from the
 * server and is cached per athlete (see `src/data/exerciseStore.ts`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface RawExercise {
  exercise_id: string;
  [key: string]: unknown;
}

const root = decodeURIComponent(new URL('..', import.meta.url).pathname);
const raw = JSON.parse(
  readFileSync(join(root, 'supabase/data/exercises.seed.json'), 'utf8')
) as { exercises: RawExercise[] };

/** The root (prerequisite-free) exercise of every movement pattern. */
const STARTER_IDS = [
  'wrist_01_gentle_circles',
  'push_01_wall_pushup',
  'pull_01_band_pull_apart',
  'pull_02_wall_slide',
  'pull_04_dead_hang',
  'core_01_dead_bug',
  'legs_01_glute_bridge',
  'legs_02_assisted_squat',
  'legs_04_tibialis_raise',
];

const byId = new Map(raw.exercises.map((exercise) => [exercise.exercise_id, exercise]));
const selected = STARTER_IDS.map((id) => {
  const exercise = byId.get(id);
  if (!exercise) throw new Error(`Missing starter exercise: ${id}`);
  return exercise;
});

const body = selected
  .map((exercise) => `  ${JSON.stringify(exercise, null, 2).split('\n').join('\n  ')},`)
  .join('\n');

const file = `/**
 * The bundled starter subset of the exercise catalog.
 *
 * GENERATED FILE — do not edit by hand.
 * Regenerate with:  bun run scripts/generate_starter_subset.ts
 *
 * The canonical catalog lives in Supabase (\`public.exercises\`) and is
 * fetched at runtime; only this small subset (the root exercise of every
 * movement pattern) is bundled so the app is never completely empty.
 */

import { Exercise } from './exerciseTypes';

export const STARTER_EXERCISES: Exercise[] = [
${body}
];
`;

writeFileSync(join(root, 'src/data/starterCatalog.ts'), file);
console.log(`Wrote ${selected.length} starter exercises to src/data/starterCatalog.ts`);
