/**
 * Smoke test for the assignment / DAG engine.
 *
 * It proves that today's assigned session can be computed from the bundled
 * starter catalog without hanging or throwing — the path the Today tab runs
 * during the first render after hydration.
 *
 * Run with: bun run scripts/assignment-smoke.ts
 */
import { mock } from 'bun:test';

mock.module('react-native', () => ({ Platform: { OS: 'android' } }));

const { buildGoalPath, getDagFrontier, getWarmupFor } = await import(
  '../src/lib/progress'
);
const { getActiveExercises } = await import('../src/data/exercises');

const catalog = getActiveExercises();
console.log('catalog size ->', catalog.length);

const started = Date.now();
const path = buildGoalPath('full_body');
console.log('buildGoalPath ->', path.length, 'exercises', `in ${Date.now() - started}ms`);

const frontier = getDagFrontier('full_body', { exerciseProgress: {} } as never);
console.log('getDagFrontier ->', frontier.length, 'exercises');

const warmup = getWarmupFor(frontier, { exerciseProgress: {} } as never);
console.log('getWarmupFor ->', warmup.length, 'exercises');
