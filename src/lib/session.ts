import {
  ALL_EXERCISES,
  Exercise,
  getExerciseById,
} from '../data/exercises';
import { COOLDOWN_ROUTINES, COOLDOWN_TOTAL_SECONDS } from '../data/cooldown';
import {
  ProgressState,
  SetLog,
  UserProfile,
  getAssignedSession,
  resolveExerciseForProfile,
  targetsForProfile,
} from './progress';
import { localStore, readJson, writeJson } from './storage';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** The four phases of a guided session. */
export type SessionPhase = 'warmup' | 'main' | 'cooldown' | 'summary';

/** How a single exercise in the main block is trained. */
export type SessionExerciseMode = 'reps' | 'hold';

/** A planned exercise inside the session. */
export interface SessionPlanEntry {
  exerciseId: string;
  kind: 'warmup' | 'main';
  targetSets: number;
  targetReps: number | null;
  targetHoldSeconds: number | null;
  restSeconds: number;
  mode: SessionExerciseMode;
}

/** The persisted shape of a session plan. */
export interface SessionPlan {
  date: string;
  warmup: SessionPlanEntry[];
  main: SessionPlanEntry[];
  estimatedMinutes: number;
}

/** One logged set — the only source of truth for "work actually done". */
export interface LoggedSet {
  exerciseId: string;
  kind: 'warmup' | 'main';
  /** 1-based set number within the exercise. */
  setNumber: number;
  reps: number | null;
  holdSeconds: number | null;
  /** Wall-clock length of the set in seconds. */
  elapsedSeconds: number;
  loggedAt: string;
}

/** The in-progress session, persisted after every logged set. */
export interface ActiveSession {
  sessionId: string;
  date: string;
  phase: SessionPhase;
  plan: SessionPlan;
  warmupIndex: number;
  exerciseIndex: number;
  setIndex: number;
  cooldownIndex: number;
  loggedSets: LoggedSet[];
  startedAt: string;
  updatedAt: string;
  /** True once the summary has been reached and XP has been granted. */
  finished: boolean;
  /** True once the XP for this session has been committed to the ledger. */
  committed: boolean;
  /** XP granted when the session was committed (so a reload still shows it). */
  xpAwarded: number;
  /** Exercise ids mastered during this session. */
  masteredExerciseIds: string[];
  /** Badge ids unlocked during this session. */
  unlockedBadgeIds: string[];
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

export const ACTIVE_SESSION_KEY = 'calisthenics.activeSession.v1';

/** Reads the persisted in-progress session, if there is one. */
export async function readActiveSession(): Promise<ActiveSession | null> {
  const session = await readJson<ActiveSession | null>(localStore, ACTIVE_SESSION_KEY, null);
  if (!session || !session.plan || !Array.isArray(session.loggedSets)) return null;
  return session;
}

/** Persists the in-progress session. */
export async function writeActiveSession(session: ActiveSession): Promise<void> {
  await writeJson(localStore, ACTIVE_SESSION_KEY, session);
}

/** Removes the persisted session. */
export async function clearActiveSession(): Promise<void> {
  await writeJson(localStore, ACTIVE_SESSION_KEY, null);
}

/* ------------------------------------------------------------------ */
/* Plan building                                                       */
/* ------------------------------------------------------------------ */

function toPlanEntry(
  exercise: Exercise,
  kind: 'warmup' | 'main',
  targetSets: number,
  targetReps: number | null,
  targetHoldSeconds: number | null
): SessionPlanEntry {
  return {
    exerciseId: exercise.exercise_id,
    kind,
    targetSets,
    targetReps,
    targetHoldSeconds,
    restSeconds: exercise.mastery_criteria.rest_seconds,
    mode: targetReps === null && targetHoldSeconds !== null ? 'hold' : 'reps',
  };
}

/**
 * The mandatory warm-up block.
 *
 * Today's wrist-prep ancestors are used when they exist; otherwise the whole
 * wrist-prep track is used so the athlete always warms up before training.
 */
function buildWarmup(
  profile: UserProfile,
  progress: ProgressState,
  dateKey: string
): SessionPlanEntry[] {
  const assigned = getAssignedSession(profile, progress, dateKey);
  const fromAssignment = assigned.warmup.map((item) =>
    toPlanEntry(item.exercise, 'warmup', 1, item.targetReps, item.targetHoldSeconds)
  );
  if (fromAssignment.length > 0) return fromAssignment;

  return ALL_EXERCISES.filter(
    (exercise) =>
      exercise.movement_pattern === 'wrist_prep' &&
      resolveExerciseForProfile(exercise, profile) !== null
  )
    .sort((a, b) => a.level - b.level || a.exercise_id.localeCompare(b.exercise_id))
    .map((exercise) => {
      const targets = targetsForProfile(exercise, profile);
      return toPlanEntry(exercise, 'warmup', 1, targets.reps, targets.holdSeconds);
    });
}

/**
 * Builds today's guided session plan: warm-up block, main block and an
 * estimated duration. Everything is derived deterministically on-device.
 */
export function buildSessionPlan(
  profile: UserProfile,
  progress: ProgressState,
  dateKey: string
): SessionPlan {
  const assigned = getAssignedSession(profile, progress, dateKey);

  const warmup = buildWarmup(profile, progress, dateKey);
  const main = assigned.main.map((item) =>
    toPlanEntry(
      item.exercise,
      'main',
      item.targetSets,
      item.targetReps,
      item.targetHoldSeconds
    )
  );

  const warmupSeconds = warmup.length * 45;
  const mainSeconds = main.reduce(
    (sum, entry) =>
      sum +
      entry.targetSets * 50 +
      Math.max(0, entry.targetSets - 1) * entry.restSeconds,
    0
  );
  const estimatedMinutes = Math.max(
    1,
    Math.round((warmupSeconds + mainSeconds + COOLDOWN_TOTAL_SECONDS) / 60)
  );

  return { date: dateKey, warmup, main, estimatedMinutes };
}

/* ------------------------------------------------------------------ */
/* Session lifecycle                                                   */
/* ------------------------------------------------------------------ */

/** Creates a brand-new session from a plan. */
export function createActiveSession(plan: SessionPlan): ActiveSession {
  const now = new Date().toISOString();
  return {
    sessionId: `session-${plan.date}-${now}`,
    date: plan.date,
    phase: plan.warmup.length > 0 ? 'warmup' : plan.main.length > 0 ? 'main' : 'cooldown',
    plan,
    warmupIndex: 0,
    exerciseIndex: 0,
    setIndex: 0,
    cooldownIndex: 0,
    loggedSets: [],
    startedAt: now,
    updatedAt: now,
    finished: false,
    committed: false,
    xpAwarded: 0,
    masteredExerciseIds: [],
    unlockedBadgeIds: [],
  };
}

/** Resolves a plan entry back to its full exercise record. */
export function resolveEntry(
  entry: SessionPlanEntry
): { exercise: Exercise; entry: SessionPlanEntry } | null {
  const exercise = getExerciseById(entry.exerciseId);
  if (!exercise) return null;
  return { exercise, entry };
}

/**
 * Aggregates the logged sets of one exercise into the single summary log the
 * progress engine expects.
 *
 * `sets` counts the real logged sets, `reps` is the best set and
 * `holdSeconds` is the longest hold — so mastery is only granted when the
 * athlete genuinely did the work.
 */
export function summariseLoggedSets(
  loggedSets: LoggedSet[],
  exerciseId: string
): SetLog {
  const own = loggedSets.filter(
    (set) => set.exerciseId === exerciseId && set.kind === 'main'
  );
  const reps = own
    .map((set) => set.reps)
    .filter((value): value is number => typeof value === 'number');
  const holds = own
    .map((set) => set.holdSeconds)
    .filter((value): value is number => typeof value === 'number');

  return {
    sets: own.length,
    reps: reps.length > 0 ? Math.max(...reps) : null,
    holdSeconds: holds.length > 0 ? Math.max(...holds) : null,
  };
}

/** The summary log entries for every main exercise that has real logged sets. */
export function buildCommitEntries(
  loggedSets: LoggedSet[],
  plan: SessionPlan
): { exerciseId: string; log: SetLog }[] {
  return plan.main
    .map((entry) => {
      const log = summariseLoggedSets(loggedSets, entry.exerciseId);
      return { exerciseId: entry.exerciseId, log };
    })
    .filter((entry) => entry.log.sets > 0);
}

/** Totals shown on the summary screen. */
export interface SessionTotals {
  durationSeconds: number;
  setsCompleted: number;
  totalReps: number;
  totalHoldSeconds: number;
  exercisesTrained: number;
}

export function computeTotals(
  loggedSets: LoggedSet[],
  startedAt: string,
  endedAt: string
): SessionTotals {
  const mainSets = loggedSets.filter((set) => set.kind === 'main');
  const durationSeconds = Math.max(
    0,
    Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000)
  );
  return {
    durationSeconds,
    setsCompleted: mainSets.length,
    totalReps: mainSets.reduce(
      (sum, set) => sum + (set.reps ?? 0),
      0
    ),
    totalHoldSeconds: mainSets.reduce(
      (sum, set) => sum + (set.holdSeconds ?? 0),
      0
    ),
    exercisesTrained: new Set(mainSets.map((set) => set.exerciseId)).size,
  };
}

/** The number of cool-down items in the block. */
export const COOLDOWN_ITEM_COUNT = COOLDOWN_ROUTINES.length;
