import {
  ContraindicationTag,
  Equipment,
  Exercise,
  MovementPattern,
  getActiveExercises,
  getExerciseById,
  getExercisesByPattern,
} from '../data/exercises';
import { getBadgeDefinition } from './badges';
import { seedFromString, seededRandom } from './hash';
import { RankInfo, levelToRank, xpLevelToUserRank } from './ranks';
import { StepSource, creditedSteps } from './steps';

/* ------------------------------------------------------------------ */
/* Goals                                                               */
/* ------------------------------------------------------------------ */

export type GoalId =
  | 'push_strength'
  | 'pull_strength'
  | 'core_6pack'
  | 'legs_strength'
  | 'wrist_mobility'
  | 'full_body';

export interface GoalDefinition {
  id: GoalId;
  label: string;
  description: string;
  patterns: MovementPattern[];
  icon: 'dumbbell' | 'anchor' | 'target' | 'footprints' | 'hand' | 'layers';
}

export const GOALS: GoalDefinition[] = [
  {
    id: 'push_strength',
    label: 'Push Strength',
    description: 'Build pressing power from the wall to full push-ups.',
    patterns: ['push'],
    icon: 'dumbbell',
  },
  {
    id: 'pull_strength',
    label: 'Pull Strength',
    description: 'Progress from wall slides to weighted-style pulling.',
    patterns: ['pull'],
    icon: 'anchor',
  },
  {
    id: 'core_6pack',
    label: '6-Pack / Core',
    description: 'Own dead bugs, planks, hollow holds and side planks.',
    patterns: ['core'],
    icon: 'target',
  },
  {
    id: 'legs_strength',
    label: 'Legs',
    description: 'Squat, hinge and split-squat progressions.',
    patterns: ['legs'],
    icon: 'footprints',
  },
  {
    id: 'wrist_mobility',
    label: 'Wrist & Mobility',
    description: 'Prepare the wrists and shoulders for everything else.',
    patterns: ['wrist_prep'],
    icon: 'hand',
  },
  {
    id: 'full_body',
    label: 'Full-Body Balance',
    description: 'Train every track at once for complete conditioning.',
    patterns: ['push', 'pull', 'core', 'legs', 'wrist_prep'],
    icon: 'layers',
  },
];

export const GOAL_BY_ID: Record<GoalId, GoalDefinition> = GOALS.reduce(
  (acc, goal) => {
    acc[goal.id] = goal;
    return acc;
  },
  {} as Record<GoalId, GoalDefinition>
);

export function getGoal(id: GoalId): GoalDefinition {
  return GOAL_BY_ID[id] ?? GOALS[0];
}

/* ------------------------------------------------------------------ */
/* Profile & progress models                                           */
/* ------------------------------------------------------------------ */

export type UnitSystem = 'metric' | 'imperial';
export type Sex = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface UserProfile {
  displayName: string;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  sex: Sex | null;
  countryCode: string | null;
  timezone: string | null;
  lockedTimezone: boolean;
  unitPreference: UnitSystem;
  parQPlusCompleted: boolean;
  parQPlusCompletedAt: string | null;
  parqHasRedFlag: boolean;
  parQPlusAnswers: Record<string, boolean>;
  activePainTags: ContraindicationTag[];
  under18Mode: boolean;
  equipment: Equipment[];
  trainingDaysPerWeek: number;
  sessionDurationMinutes: number;
  activeGoal: GoalId;
  secondaryGoals: GoalId[];
  showcasedBadgeIds: string[];
  onboardingCompleted: boolean;
  /** Athlete-calibrated step length in centimetres (overrides the height default). */
  calibratedStepLengthCm: number | null;
  /** Short shareable friend code, e.g. `CALI-7K3M`. */
  friendCode: string | null;
}

export type ExerciseStatus = 'locked' | 'unlocked' | 'mastered';

export interface ExerciseProgress {
  exerciseId: string;
  status: ExerciseStatus;
  masteryXp: number;
  timesCompleted: number;
  mastered: boolean;
  /** Current working target the athlete is aiming at. */
  currentTargetSets: number;
  currentTargetReps: number | null;
  currentTargetHoldSeconds: number | null;
  bestSets: number;
  bestReps: number | null;
  bestHoldSeconds: number | null;
  /** True when the athlete passed the skip test instead of logging the work. */
  skippedViaTest: boolean;
  updatedAt: string | null;
}

export interface QuestProgress {
  questId: string;
  completed: boolean;
  progress: number;
  target: number;
}

/** One calendar day of step activity for the athlete. */
export interface DailyStepLog {
  /** Local date key (YYYY-MM-DD) in the athlete's locked timezone. */
  date: string;
  /** Raw steps observed, including any above the XP cap. */
  steps: number;
  /** Steps that qualify for XP (capped at 15,000/day). */
  creditedSteps: number;
  /** Distance derived from steps and the athlete's step length. */
  distanceKm: number;
  /** Where the steps came from. */
  source: StepSource;
  /** True when an impossible velocity spike was detected. */
  flagged: boolean;
  /** Whether the athlete has claimed this day's step-quest XP. */
  claimed: boolean;
}

export interface WorkoutSession {
  date: string;
  exerciseIds: string[];
  xpEarned: number;
  completed: boolean;
  /** Wall-clock length of the session in seconds (when known). */
  durationSeconds?: number;
  /** Total sets logged across the session (when known). */
  sets?: number;
  /** Total reps logged across the session (when known). */
  reps?: number;
  /** Total hold seconds logged across the session (when known). */
  holdSeconds?: number;
  /** The exercise ids that were actually completed (worth XP). */
  completedExerciseIds?: string[];
}

export interface BadgeProgress {
  badgeId: string;
  exerciseId: string;
  tier: string;
  unlockedAt: string;
  isShowcased: boolean;
}

export interface ProgressState {
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  /** Streak-freeze tokens available (capped at 2). */
  freezeTokens: number;
  /** Number of active days, used to award a freeze token every 7 days. */
  activeDays: number;
  exerciseProgress: Record<string, ExerciseProgress>;
  quests: Record<string, QuestProgress>;
  sessions: WorkoutSession[];
  badges: Record<string, BadgeProgress>;
  /** Daily step activity keyed by local date. */
  stepLogs: Record<string, DailyStepLog>;
  /** Ids of XP events already granted, so retries never double-count. */
  xpEventIds: string[];
  /** The XP amount granted for each event id, so weekly totals can be summed. */
  xpEventAmounts: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

export const emptyProfile: UserProfile = {
  displayName: '',
  age: null,
  heightCm: null,
  weightKg: null,
  sex: null,
  countryCode: null,
  timezone: null,
  lockedTimezone: false,
  unitPreference: 'metric',
  parQPlusCompleted: false,
  parQPlusCompletedAt: null,
  parqHasRedFlag: false,
  parQPlusAnswers: {},
  activePainTags: [],
  under18Mode: false,
  equipment: ['none', 'wall', 'elevated_surface'],
  trainingDaysPerWeek: 3,
  sessionDurationMinutes: 25,
  activeGoal: 'full_body',
  secondaryGoals: [],
  showcasedBadgeIds: [],
  onboardingCompleted: false,
  calibratedStepLengthCm: null,
  friendCode: null,
};

export const defaultProgress: ProgressState = {
  totalXp: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
  freezeTokens: 0,
  activeDays: 0,
  exerciseProgress: {},
  quests: {},
  sessions: [],
  badges: {},
  stepLogs: {},
  xpEventIds: [],
  xpEventAmounts: {},
};

/* ------------------------------------------------------------------ */
/* XP curve & levels                                                   */
/* ------------------------------------------------------------------ */

/**
 * Canonical XP curve. `L` is the level the athlete is currently on; the
 * result is the XP required to advance from `L` to `L + 1`.
 */
export function xpToNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round((100 * Math.pow(safeLevel, 1.5)) / 10) * 10;
}

export interface LevelInfo {
  level: number;
  xpIntoLevel: number;
  xpForLevel: number;
  xpToNext: number;
  totalXp: number;
  /** Overall player rank, derived from the XP level. */
  rank: RankInfo;
}

/** Derives the athlete's level from their canonical total XP. */
export function levelFromXp(totalXp: number): LevelInfo {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  let required = xpToNextLevel(level);

  while (remaining >= required && level < 99) {
    remaining -= required;
    level += 1;
    required = xpToNextLevel(level);
  }

  return {
    level,
    xpIntoLevel: remaining,
    xpForLevel: required,
    xpToNext: required,
    totalXp: Math.max(0, Math.floor(totalXp)),
    rank: xpLevelToUserRank(level),
  };
}

/* ------------------------------------------------------------------ */
/* Dates & streaks                                                     */
/* ------------------------------------------------------------------ */

/** Local-date key (YYYY-MM-DD) for a timestamp in a given timezone. */
export function localDateKey(date: Date, timezone?: string | null): string {
  if (!timezone) {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function todayKey(timezone?: string | null): string {
  return localDateKey(new Date(), timezone);
}

export function dayDifference(a: string, b: string): number {
  const toTime = (value: string): number => {
    const [y, m, d] = value.split('-').map((part) => Number.parseInt(part, 10));
    return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((toTime(a) - toTime(b)) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Exercise progress helpers                                           */
/* ------------------------------------------------------------------ */

export function getExerciseProgress(
  progress: ProgressState,
  exerciseId: string
): ExerciseProgress | undefined {
  return progress.exerciseProgress[exerciseId];
}

export function isMastered(progress: ProgressState, exerciseId: string): boolean {
  return progress.exerciseProgress[exerciseId]?.mastered === true;
}

/**
 * A prerequisite is satisfied when the athlete has mastered it or has
 * explicitly passed its skip test. There is no hardcoded bypass.
 */
export function isPrerequisiteSatisfied(
  progress: ProgressState,
  exerciseId: string
): boolean {
  const entry = progress.exerciseProgress[exerciseId];
  if (!entry) return false;
  return entry.mastered || entry.skippedViaTest;
}

/** Builds a default progress entry seeded from the exercise's mastery criteria. */
export function createExerciseProgress(exercise: Exercise): ExerciseProgress {
  return {
    exerciseId: exercise.exercise_id,
    status: 'unlocked',
    masteryXp: 0,
    timesCompleted: 0,
    mastered: false,
    currentTargetSets: exercise.mastery_criteria.sets,
    currentTargetReps: exercise.mastery_criteria.reps,
    currentTargetHoldSeconds: exercise.mastery_criteria.hold_seconds,
    bestSets: 0,
    bestReps: 0,
    bestHoldSeconds: 0,
    skippedViaTest: false,
    updatedAt: null,
  };
}

export function ensureExerciseProgress(
  progress: ProgressState,
  exercise: Exercise
): ExerciseProgress {
  const existing = progress.exerciseProgress[exercise.exercise_id];
  if (existing) return existing;
  return createExerciseProgress(exercise);
}

/* ------------------------------------------------------------------ */
/* DAG: backward chaining with Kahn's algorithm                        */
/* ------------------------------------------------------------------ */

export interface DagNode {
  exercise: Exercise;
  prerequisites: string[];
}

/**
 * Builds the prerequisite graph for a set of goal tracks.
 *
 * The graph includes every exercise in the requested patterns plus all of
 * their ancestors, so the resulting path is always valid.
 */
export function buildDag(patterns: MovementPattern[]): DagNode[] {
  const included = new Set<string>();
  const catalog = getActiveExercises();
  const byId = new Map(catalog.map((exercise) => [exercise.exercise_id, exercise]));

  const visit = (id: string): void => {
    if (included.has(id)) return;
    const exercise = byId.get(id);
    if (!exercise) return;
    included.add(id);
    for (const prerequisite of exercise.prerequisite_ids) visit(prerequisite);
  };

  for (const exercise of catalog) {
    if (patterns.includes(exercise.movement_pattern)) visit(exercise.exercise_id);
  }

  return catalog.filter((exercise) => included.has(exercise.exercise_id)).map(
    (exercise) => ({
      exercise,
      prerequisites: exercise.prerequisite_ids.filter((id) => included.has(id)),
    })
  );
}

/**
 * Topologically sorts the DAG with Kahn's algorithm so prerequisites always
 * appear before the exercises that depend on them.
 *
 * Ties are broken deterministically by exercise level then id.
 */
export function buildGoalPath(
  goalIds: GoalId[] | GoalId,
  exercises: Exercise[] = getActiveExercises(),
  progressMap: Record<string, ExerciseProgress> = {}
): Exercise[] {
  const goals = Array.isArray(goalIds) ? goalIds : [goalIds];
  const patterns: MovementPattern[] = [];
  for (const goalId of goals) {
    for (const pattern of getGoal(goalId).patterns) {
      if (!patterns.includes(pattern)) patterns.push(pattern);
    }
  }

  const byId = new Map(exercises.map((exercise) => [exercise.exercise_id, exercise]));
  const included = new Set<string>();

  const visit = (id: string): void => {
    if (included.has(id)) return;
    const exercise = byId.get(id);
    if (!exercise) return;
    included.add(id);
    for (const prerequisite of exercise.prerequisite_ids) visit(prerequisite);
  };

  for (const exercise of exercises) {
    if (patterns.includes(exercise.movement_pattern)) visit(exercise.exercise_id);
  }

  const nodes = exercises.filter((exercise) => included.has(exercise.exercise_id));
  const indegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const node of nodes) {
    const prerequisites = node.prerequisite_ids.filter((id) => included.has(id));
    indegree.set(node.exercise_id, prerequisites.length);
    for (const prerequisite of prerequisites) {
      const list = dependents.get(prerequisite) ?? [];
      list.push(node.exercise_id);
      dependents.set(prerequisite, list);
    }
  }

  const ready = nodes
    .filter((node) => (indegree.get(node.exercise_id) ?? 0) === 0)
    .sort((a, b) => a.level - b.level || a.exercise_id.localeCompare(b.exercise_id));

  const ordered: Exercise[] = [];
  while (ready.length > 0) {
    const node = ready.shift() as Exercise;
    ordered.push(node);
    for (const dependentId of dependents.get(node.exercise_id) ?? []) {
      const next = (indegree.get(dependentId) ?? 0) - 1;
      indegree.set(dependentId, next);
      if (next === 0) {
        const dependent = byId.get(dependentId);
        if (dependent) {
          ready.push(dependent);
          ready.sort((a, b) => a.level - b.level || a.exercise_id.localeCompare(b.exercise_id));
        }
      }
    }
  }

  // Any node left out by a malformed graph is appended in stable order.
  if (ordered.length < nodes.length) {
    const seen = new Set(ordered.map((exercise) => exercise.exercise_id));
    for (const node of nodes) {
      if (!seen.has(node.exercise_id)) ordered.push(node);
    }
  }

  // `progressMap` is accepted so callers can reason about ordering relative to
  // current progress; the topological order itself is independent of it.
  void progressMap;
  return ordered;
}

/**
 * The "frontier": exercises whose prerequisites are satisfied but which are
 * not yet mastered. These are the nodes the athlete can work on next.
 */
export function getDagFrontier(
  goalIds: GoalId[] | GoalId,
  progress: ProgressState
): Exercise[] {
  const path = buildGoalPath(goalIds, getActiveExercises(), progress.exerciseProgress);
  return path.filter((exercise) => {
    const entry = progress.exerciseProgress[exercise.exercise_id];
    if (entry?.mastered) return false;
    return exercise.prerequisite_ids.every((id) => isPrerequisiteSatisfied(progress, id));
  });
}

/** The next node after `exerciseId` on the goal path, if any. */
export function getNextOnPath(
  goalIds: GoalId[] | GoalId,
  exerciseId: string,
  progress: ProgressState
): Exercise | undefined {
  const path = buildGoalPath(goalIds, getActiveExercises(), progress.exerciseProgress);
  const index = path.findIndex((exercise) => exercise.exercise_id === exerciseId);
  if (index === -1) return undefined;
  return path.slice(index + 1).find((exercise) => !progress.exerciseProgress[exercise.exercise_id]?.mastered);
}

/* ------------------------------------------------------------------ */
/* Profile-aware filtering                                             */
/* ------------------------------------------------------------------ */

export function hasEquipment(exercise: Exercise, equipment: Equipment[]): boolean {
  if (exercise.equipment_required.length === 0) return true;
  return exercise.equipment_required.every((item) => equipment.includes(item));
}

export function isContraindicated(
  exercise: Exercise,
  activePainTags: ContraindicationTag[]
): boolean {
  return exercise.contraindication_tags.some((tag) => activePainTags.includes(tag));
}

/**
 * Applies every safety and equipment filter for the athlete.
 * Returns `null` when the exercise must not be assigned.
 */
export function resolveExerciseForProfile(
  exercise: Exercise,
  profile: UserProfile
): Exercise | null {
  if (profile.under18Mode && !exercise.age_safe_under_18) return null;
  if (!hasEquipment(exercise, profile.equipment)) return null;
  if (isContraindicated(exercise, profile.activePainTags)) return null;
  if (profile.parqHasRedFlag && isHighIntensityBlocked(exercise, profile)) return null;
  return exercise;
}

/**
 * A PAR-Q+ red flag blocks high-intensity and inverted progressions until the
 * athlete has been medically cleared.
 */
export function isHighIntensityBlocked(
  exercise: Exercise,
  profile: UserProfile
): boolean {
  if (!profile.parqHasRedFlag) return false;
  const inverted = exercise.equipment_required.includes('rings');
  const advanced =
    exercise.is_straight_arm_tendon_intensive || exercise.level >= 4 || inverted;
  return advanced;
}

/**
 * Conservative targets for under-18 athletes.
 */
export function targetsForProfile(
  exercise: Exercise,
  profile: UserProfile
): { sets: number; reps: number | null; holdSeconds: number | null } {
  const criteria = exercise.mastery_criteria;
  if (!profile.under18Mode) {
    return {
      sets: criteria.sets,
      reps: criteria.reps,
      holdSeconds: criteria.hold_seconds,
    };
  }
  return {
    sets: Math.max(1, Math.min(3, criteria.sets)),
    reps: criteria.reps === null ? null : Math.max(6, Math.min(15, criteria.reps)),
    holdSeconds: criteria.hold_seconds === null ? null : Math.min(30, criteria.hold_seconds),
  };
}

/* ------------------------------------------------------------------ */
/* Aim-first assignment                                                */
/* ------------------------------------------------------------------ */

export interface AssignedExercise {
  exercise: Exercise;
  kind: 'warmup' | 'main';
  targetSets: number;
  targetReps: number | null;
  targetHoldSeconds: number | null;
  xp: number;
}

export interface AssignedSession {
  warmup: AssignedExercise[];
  main: AssignedExercise[];
  all: AssignedExercise[];
}

/**
 * The wrist-prep ancestors required by a given exercise, in level order.
 * These are prepended as a mandatory warm-up block.
 */
export function getWarmupFor(
  exercises: Exercise[],
  progress: ProgressState
): Exercise[] {
  const ids = new Set<string>();
  // Guard against a malformed server catalog: a cycle in `prerequisite_ids`
  // would otherwise recurse forever and freeze the start-up.
  const seen = new Set<string>();

  const visit = (exercise: Exercise): void => {
    if (seen.has(exercise.exercise_id)) return;
    seen.add(exercise.exercise_id);
    for (const prerequisiteId of exercise.prerequisite_ids) {
      const prerequisite = getExerciseById(prerequisiteId);
      if (!prerequisite) continue;
      if (prerequisite.movement_pattern === 'wrist_prep') {
        ids.add(prerequisite.exercise_id);
      }
      visit(prerequisite);
    }
  };

  exercises.forEach(visit);

  return Array.from(ids)
    .map((id) => getExerciseById(id))
    .filter((exercise): exercise is Exercise => Boolean(exercise))
    .sort((a, b) => a.level - b.level || a.exercise_id.localeCompare(b.exercise_id))
    .filter((exercise) => !progress.exerciseProgress[exercise.exercise_id]?.mastered);
}

/**
 * Builds today's assigned session: a mandatory warm-up block plus the lowest
 * unmastered frontier nodes matching the athlete's aim, equipment, pain tags
 * and under-18 mode.
 */
export function getAssignedSession(
  profile: UserProfile,
  progress: ProgressState,
  dateKey: string
): AssignedSession {
  const goalIds: GoalId[] = [profile.activeGoal, ...profile.secondaryGoals];
  const frontier = getDagFrontier(goalIds, progress);

  const usable = frontier.filter((exercise) => resolveExerciseForProfile(exercise, profile));

  // Deterministic daily ordering, seeded by the athlete and the date.
  const random = seededRandom(seedFromString(`${profile.displayName}|${dateKey}|ASSIGN`));
  const ordered = [...usable].sort((a, b) => {
    const jitterA = random();
    const jitterB = random();
    return (
      a.level - b.level ||
      jitterA - jitterB ||
      a.exercise_id.localeCompare(b.exercise_id)
    );
  });

  const mainCount = profile.sessionDurationMinutes >= 45 ? 4 : profile.sessionDurationMinutes >= 30 ? 3 : 2;
  const mainExercises = ordered.slice(0, mainCount);

  const warmupExercises = getWarmupFor(mainExercises, progress).filter((exercise) =>
    resolveExerciseForProfile(exercise, profile)
  );

  const toAssigned = (exercise: Exercise, kind: 'warmup' | 'main'): AssignedExercise => {
    const targets = targetsForProfile(exercise, profile);
    const entry = progress.exerciseProgress[exercise.exercise_id];
    const targetSets = entry?.currentTargetSets ?? targets.sets;
    const targetReps = entry?.currentTargetReps ?? targets.reps;
    const targetHoldSeconds = entry?.currentTargetHoldSeconds ?? targets.holdSeconds;
    return {
      exercise,
      kind,
      targetSets,
      targetReps,
      targetHoldSeconds,
      xp: exercise.base_xp,
    };
  };

  const warmup = warmupExercises.map((exercise) => toAssigned(exercise, 'warmup'));
  const main = mainExercises.map((exercise) => toAssigned(exercise, 'main'));

  return { warmup, main, all: [...warmup, ...main] };
}

/**
 * The joint-safe substitute for an assigned exercise. Only the exercise's own
 * `joint_friendly_alt_ids` are considered.
 */
export function getSwapTarget(
  exercise: Exercise,
  profile: UserProfile
): Exercise | null {
  for (const id of exercise.joint_friendly_alt_ids) {
    const candidate = getExerciseById(id);
    if (!candidate) continue;
    if (isContraindicated(candidate, profile.activePainTags)) continue;
    if (!hasEquipment(candidate, profile.equipment)) continue;
    if (profile.under18Mode && !candidate.age_safe_under_18) continue;
    return candidate;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Daily quests                                                        */
/* ------------------------------------------------------------------ */

export interface DailyQuest {
  questId: string;
  title: string;
  detail: string;
  target: number;
  unit: string;
  xpReward: number;
  icon: 'flame' | 'target' | 'star';
  /** The exercise a stretch quest refers to, when applicable. */
  exerciseId?: string;
  /** Whether the quest is driven by hardware-verified steps. */
  kind: 'steps' | 'exercise';
}

const STEP_TARGETS = [5000, 6500, 8000, 10000];

/**
 * Deterministic daily quests seeded from
 * `SHA256(user_id + "|DAILY-" + YYYY-MM-DD_local_locked_tz + "|v1")`.
 */
export function getDailyQuests(
  userId: string,
  dateKey: string,
  timezone: string | null,
  progress: ProgressState
): DailyQuest[] {
  const seedValue = `${userId}|DAILY-${dateKey}|v1`;
  const random = seededRandom(seedFromString(seedValue));

  const stepTarget = STEP_TARGETS[Math.floor(random() * STEP_TARGETS.length) % STEP_TARGETS.length];
  const stepXp = 40 + Math.floor(random() * 4) * 10;

  const frontier = getDagFrontier('full_body', progress);
  const stretchExercise =
    frontier[Math.floor(random() * Math.max(1, frontier.length))] ?? frontier[0];

  const quests: DailyQuest[] = [
    {
      questId: `daily-${dateKey}-steps`,
      title: 'Daily Steps',
      detail: `Walk ${stepTarget.toLocaleString()} steps today.`,
      target: stepTarget,
      unit: 'steps',
      xpReward: stepXp,
      icon: 'flame',
      kind: 'steps',
    },
  ];

  if (stretchExercise) {
    const target = stretchExercise.mastery_criteria.hold_seconds ?? 30;
    quests.push({
      questId: `daily-${dateKey}-stretch`,
      title: 'Stretch Session',
      detail: `Complete 2 sets of ${stretchExercise.name}.`,
      target: 2,
      unit: 'sets',
      xpReward: 60,
      icon: 'target',
      exerciseId: stretchExercise.exercise_id,
      kind: 'exercise',
    });
  } else {
    quests.push({
      questId: `daily-${dateKey}-stretch`,
      title: 'Mobility Reset',
      detail: 'Hold a 30 second hollow-body tuck for 2 sets.',
      target: 2,
      unit: 'sets',
      xpReward: 60,
      icon: 'target',
      kind: 'exercise',
    });
  }

  return quests;
}

/* ------------------------------------------------------------------ */
/* Session recording & mastery                                         */
/* ------------------------------------------------------------------ */

export interface SetLog {
  sets: number;
  reps: number | null;
  holdSeconds: number | null;
}

export interface SessionRecordResult {
  progress: ProgressState;
  xpEarned: number;
  masteredExerciseIds: string[];
  unlockedBadgeIds: string[];
}

/**
 * Grants XP exactly once per `eventId`. Network retries reuse the same id so
 * XP is never double-counted.
 */
export function grantXp(
  progress: ProgressState,
  amount: number,
  eventId: string
): { progress: ProgressState; granted: number } {
  if (progress.xpEventIds.includes(eventId)) {
    return { progress, granted: 0 };
  }
  return {
    progress: {
      ...progress,
      totalXp: progress.totalXp + amount,
      xpEventIds: [...progress.xpEventIds, eventId],
      xpEventAmounts: { ...progress.xpEventAmounts, [eventId]: amount },
    },
    granted: amount,
  };
}

/**
 * Checks whether a logged set meets the exercise's mastery criteria.
 */
export function meetsMasteryCriteria(exercise: Exercise, log: SetLog): boolean {
  const criteria = exercise.mastery_criteria;
  if (log.sets < criteria.sets) return false;
  if (criteria.reps !== null) {
    if (log.reps === null || log.reps < criteria.reps) return false;
  }
  if (criteria.hold_seconds !== null) {
    if (log.holdSeconds === null || log.holdSeconds < criteria.hold_seconds) return false;
  }
  return true;
}

/** Summarises the logged work in a session for the history feed. */
export function sessionTotals(entries: { exerciseId: string; log: SetLog }[]): {
  sets: number;
  reps: number;
  holdSeconds: number;
} {
  return entries.reduce(
    (acc, entry) => ({
      sets: acc.sets + (entry.log.sets ?? 0),
      reps: acc.reps + (entry.log.reps ?? 0),
      holdSeconds: acc.holdSeconds + (entry.log.holdSeconds ?? 0),
    }),
    { sets: 0, reps: 0, holdSeconds: 0 }
  );
}

/**
 * Records a completed session.
 *
 * Mastery is granted only when the *logged* sets, reps or hold seconds meet
 * the exercise's real `mastery_criteria`.
 */
export function recordSession(
  progress: ProgressState,
  entries: { exerciseId: string; log: SetLog }[],
  date: string,
  durationSeconds?: number
): SessionRecordResult {
  return recordEntries(progress, entries, date, true, true, durationSeconds);
}

/**
 * Records a session in two buckets.
 *
 * `completed` holds the exercises whose required sets were really performed —
 * they earn their XP. `partial` holds the exercises that were started but not
 * finished — they are saved locally (bests, completion count) but earn
 * nothing, so a session that was ended early can never be worth as much as a
 * finished one.
 */
export function recordSessionSplit(
  progress: ProgressState,
  completed: { exerciseId: string; log: SetLog }[],
  partial: { exerciseId: string; log: SetLog }[],
  date: string,
  durationSeconds?: number
): SessionRecordResult {
  if (completed.length === 0 && partial.length === 0) {
    return { progress, xpEarned: 0, masteredExerciseIds: [], unlockedBadgeIds: [] };
  }

  const withXp = recordEntries(progress, completed, date, true, false);
  const withoutXp = recordEntries(withXp.progress, partial, date, false, false);

  const allEntries = [...completed, ...partial];
  const exerciseIds = allEntries.map((entry) => entry.exerciseId);
  const totals = sessionTotals(allEntries);
  const next: ProgressState = {
    ...withoutXp.progress,
    sessions: [
      ...withoutXp.progress.sessions,
      {
        date,
        exerciseIds,
        xpEarned: withXp.xpEarned,
        completed: completed.length > 0,
        durationSeconds,
        sets: totals.sets,
        reps: totals.reps,
        holdSeconds: totals.holdSeconds,
        completedExerciseIds: completed.map((entry) => entry.exerciseId),
      },
    ].slice(-120),
  };

  return {
    progress: next,
    xpEarned: withXp.xpEarned,
    masteredExerciseIds: withXp.masteredExerciseIds,
    unlockedBadgeIds: withXp.unlockedBadgeIds,
  };
}

/**
 * Records real logged work **without** granting any XP.
 *
 * This is used when a guided session ends early: the sets the athlete
 * actually performed are saved (bests, completion count, session history) but
 * no XP is awarded, so partial work can never be mistaken for a full session.
 */
export function recordWorkWithoutXp(
  progress: ProgressState,
  entries: { exerciseId: string; log: SetLog }[],
  date: string
): SessionRecordResult {
  return recordEntries(progress, entries, date, false);
}

/**
 * Shared implementation behind `recordSession` and `recordWorkWithoutXp`.
 */
function recordEntries(
  progress: ProgressState,
  entries: { exerciseId: string; log: SetLog }[],
  date: string,
  awardXp: boolean,
  appendSession: boolean = true,
  durationSeconds?: number
): SessionRecordResult {
  if (entries.length === 0) {
    return { progress, xpEarned: 0, masteredExerciseIds: [], unlockedBadgeIds: [] };
  }

  let next = progress;
  let xpEarned = 0;
  const masteredExerciseIds: string[] = [];
  const unlockedBadgeIds: string[] = [];

  for (const entry of entries) {
    const exercise = getExerciseById(entry.exerciseId);
    if (!exercise) continue;

    const current = next.exerciseProgress[exercise.exercise_id] ?? createExerciseProgress(exercise);
    const criteria = exercise.mastery_criteria;

    const bestSets = Math.max(current.bestSets, entry.log.sets);
    const bestReps =
      entry.log.reps === null
        ? current.bestReps
        : Math.max(current.bestReps ?? 0, entry.log.reps);
    const bestHoldSeconds =
      entry.log.holdSeconds === null
        ? current.bestHoldSeconds
        : Math.max(current.bestHoldSeconds ?? 0, entry.log.holdSeconds);

    const met = meetsMasteryCriteria(exercise, entry.log);
    // Mastery is only ever granted when XP is granted, so partial work can
    // never consume the one-time mastery award.
    const canMaster = awardXp && met;
    const masteryXp = canMaster
      ? current.masteryXp + exercise.base_xp
      : current.masteryXp + Math.round(exercise.base_xp * 0.4);

    const updated: ExerciseProgress = {
      ...current,
      status: canMaster ? 'mastered' : current.status === 'locked' ? 'unlocked' : current.status,
      masteryXp,
      timesCompleted: current.timesCompleted + 1,
      mastered: current.mastered || canMaster,
      bestSets,
      bestReps,
      bestHoldSeconds,
      updatedAt: new Date().toISOString(),
    };

    next = {
      ...next,
      exerciseProgress: { ...next.exerciseProgress, [exercise.exercise_id]: updated },
    };

    // Completion XP — idempotent per exercise per date.
    if (awardXp) {
      const completionEventId = `session:${date}:${exercise.exercise_id}`;
      const completionXp = Math.round(exercise.base_xp * 0.4);
      const completion = grantXp(next, completionXp, completionEventId);
      next = completion.progress;
      xpEarned += completion.granted;
    }

    if (canMaster && !current.mastered) {
      masteredExerciseIds.push(exercise.exercise_id);

      // First-time mastery XP.
      const masteryEventId = `mastery:${exercise.exercise_id}`;
      const masteryAward = grantXp(next, exercise.base_xp, masteryEventId);
      next = masteryAward.progress;
      xpEarned += masteryAward.granted;

      // Badge unlock.
      const badge = getBadgeDefinition(exercise);
      if (!next.badges[badge.badgeId]) {
        next = {
          ...next,
          badges: {
            ...next.badges,
            [badge.badgeId]: {
              badgeId: badge.badgeId,
              exerciseId: exercise.exercise_id,
              tier: badge.tier,
              unlockedAt: new Date().toISOString(),
              isShowcased: false,
            },
          },
        };
        unlockedBadgeIds.push(badge.badgeId);
      }
    }
  }

  // Streak bookkeeping (with streak-freeze protection).
  next = applyStreakUpdate(next, date);

  if (appendSession) {
    const totals = sessionTotals(entries);
    next = {
      ...next,
      sessions: [
        ...next.sessions,
        {
          date,
          exerciseIds: entries.map((entry) => entry.exerciseId),
          xpEarned,
          completed: true,
          durationSeconds,
          sets: totals.sets,
          reps: totals.reps,
          holdSeconds: totals.holdSeconds,
          completedExerciseIds: entries.map((entry) => entry.exerciseId),
        },
      ].slice(-120),
    };
  }

  return { progress: next, xpEarned, masteredExerciseIds, unlockedBadgeIds };
}

/* ------------------------------------------------------------------ */
/* Streak freezes                                                      */
/* ------------------------------------------------------------------ */

/** The maximum number of streak-freeze tokens an athlete can hold. */
export const MAX_FREEZE_TOKENS = 2;

/** A freeze token is awarded for every 7 active days. */
export const FREEZE_TOKEN_INTERVAL = 7;

/**
 * Updates the streak for a given activity date.
 *
 * - Consecutive day → the streak grows.
 * - Exactly one missed calendar day → one streak-freeze token is consumed
 *   automatically so a planned rest day does not break the streak.
 * - Two or more missed days → the streak restarts.
 * - Every 7 active days the athlete earns a new freeze token (capped at 2).
 */
export function applyStreakUpdate(progress: ProgressState, date: string): ProgressState {
  const last = progress.lastActiveDate;
  if (last === date) return progress;

  const diff = last ? dayDifference(date, last) : Number.POSITIVE_INFINITY;

  let currentStreak = progress.currentStreak;
  let freezeTokens = progress.freezeTokens;
  let activeDays = progress.activeDays;

  if (diff === 1) {
    currentStreak = progress.currentStreak + 1;
    activeDays = progress.activeDays + 1;
  } else if (diff === 2 && freezeTokens > 0) {
    // A single missed day is covered by a freeze: the streak survives.
    freezeTokens = freezeTokens - 1;
    activeDays = progress.activeDays + 1;
  } else {
    currentStreak = 1;
    activeDays = progress.activeDays + 1;
  }

  // Award a freeze token for every 7 active days, capped at 2.
  if (activeDays > 0 && activeDays % FREEZE_TOKEN_INTERVAL === 0) {
    freezeTokens = Math.min(MAX_FREEZE_TOKENS, freezeTokens + 1);
  }

  return {
    ...progress,
    currentStreak,
    longestStreak: Math.max(progress.longestStreak, currentStreak),
    freezeTokens,
    activeDays,
    lastActiveDate: date,
  };
}

/* ------------------------------------------------------------------ */
/* Step tracking & the verified step quest                             */
/* ------------------------------------------------------------------ */

/**
 * Records a day's step activity.
 *
 * Only hardware-verified steps can advance the quest, and only up to the
 * daily XP cap. Extra steps are still shown but earn nothing.
 */
export function recordStepActivity(
  progress: ProgressState,
  input: {
    date: string;
    steps: number;
    distanceKm: number;
    source: StepSource;
    flagged: boolean;
  }
): ProgressState {
  const credited = creditedSteps(input.steps);
  const existing = progress.stepLogs[input.date];

  const log: DailyStepLog = {
    date: input.date,
    steps: Math.max(0, Math.floor(input.steps)),
    creditedSteps: credited,
    distanceKm: input.distanceKm,
    source: input.source,
    flagged: input.flagged || existing?.flagged === true,
    claimed: existing?.claimed ?? false,
  };

  return {
    ...progress,
    stepLogs: { ...progress.stepLogs, [input.date]: log },
  };
}

/**
 * The number of verified steps available for the step quest on a date.
 *
 * Steps from an unavailable source never count, and the credit is capped.
 */
export function getCreditedSteps(progress: ProgressState, date: string): number {
  const log = progress.stepLogs[date];
  if (!log) return 0;
  if (log.source !== 'hardware_pedometer') return 0;
  return creditedSteps(log.creditedSteps);
}

/**
 * Claims the step quest's XP exactly once.
 *
 * The XP event id is deterministic, so a retry (or a double tap) can never
 * double-count.
 */
export function claimStepQuestXp(
  progress: ProgressState,
  quest: DailyQuest,
  date: string
): { progress: ProgressState; xpEarned: number; claimed: boolean } {
  if (quest.kind !== 'steps') return { progress, xpEarned: 0, claimed: false };

  const log = progress.stepLogs[date];
  if (!log || log.claimed) return { progress, xpEarned: 0, claimed: false };

  const credited = getCreditedSteps(progress, date);
  if (credited < quest.target) return { progress, xpEarned: 0, claimed: false };

  const eventId = `quest:steps:${date}`;
  const awarded = grantXp(progress, quest.xpReward, eventId);

  return {
    progress: {
      ...awarded.progress,
      stepLogs: {
        ...awarded.progress.stepLogs,
        [date]: { ...awarded.progress.stepLogs[date], claimed: true },
      },
      quests: {
        ...awarded.progress.quests,
        [quest.questId]: {
          questId: quest.questId,
          completed: true,
          progress: quest.target,
          target: quest.target,
        },
      },
    },
    xpEarned: awarded.granted,
    claimed: awarded.granted > 0,
  };
}

/* ------------------------------------------------------------------ */
/* Completion choices                                                  */
/* ------------------------------------------------------------------ */

export const MAX_REPS_TARGET = 25;
export const MAX_HOLD_TARGET = 90;

export type CompletionChoice = 'increase' | 'advance';

export interface AdvanceResult {
  progress: ProgressState;
  masteredExerciseIds: string[];
  unlockedBadgeIds: string[];
  xpEarned: number;
  nextExercise?: Exercise;
}

/**
 * "Increase Reps / Hold" — stay on the same exercise with a slightly higher
 * target, capped safely at 25 reps or 90 seconds.
 */
export function increaseTarget(
  progress: ProgressState,
  exerciseId: string
): ProgressState {
  const exercise = getExerciseById(exerciseId);
  if (!exercise) return progress;
  const current = progress.exerciseProgress[exerciseId] ?? createExerciseProgress(exercise);

  const nextReps =
    current.currentTargetReps === null
      ? null
      : Math.min(MAX_REPS_TARGET, current.currentTargetReps + 2);
  const nextHold =
    current.currentTargetHoldSeconds === null
      ? null
      : Math.min(MAX_HOLD_TARGET, current.currentTargetHoldSeconds + 5);

  return {
    ...progress,
    exerciseProgress: {
      ...progress.exerciseProgress,
      [exerciseId]: {
        ...current,
        currentTargetReps: nextReps,
        currentTargetHoldSeconds: nextHold,
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

/**
 * "Move to Next Level" — masters the current node (if its criteria are met)
 * and points the athlete at the next node on the aim's DAG path.
 */
export function advanceToNextLevel(
  progress: ProgressState,
  exerciseId: string,
  profile: UserProfile,
  options: { skipTestPassed?: boolean; skipTest?: boolean } = {}
): AdvanceResult {
  const exercise = getExerciseById(exerciseId);
  if (!exercise) {
    return {
      progress,
      masteredExerciseIds: [],
      unlockedBadgeIds: [],
      xpEarned: 0,
    };
  }

  let next = progress;
  let xpEarned = 0;
  const masteredExerciseIds: string[] = [];
  const unlockedBadgeIds: string[] = [];

  const current = next.exerciseProgress[exerciseId] ?? createExerciseProgress(exercise);
  const criteriaMet = current.mastered;
  const skipTest = options.skipTest === true && options.skipTestPassed === true;

  if (criteriaMet || skipTest) {
    const updated: ExerciseProgress = {
      ...current,
      status: 'mastered',
      mastered: true,
      skippedViaTest: skipTest ? true : current.skippedViaTest,
      updatedAt: new Date().toISOString(),
    };
    next = {
      ...next,
      exerciseProgress: { ...next.exerciseProgress, [exerciseId]: updated },
    };

    if (!current.mastered) {
      masteredExerciseIds.push(exerciseId);

      // Mastery XP is only granted for real work, never for a skipped node.
      if (!skipTest) {
        const masteryEventId = `mastery:${exerciseId}`;
        const award = grantXp(next, exercise.base_xp, masteryEventId);
        next = award.progress;
        xpEarned += award.granted;
      }

      const badge = getBadgeDefinition(exercise);
      if (!next.badges[badge.badgeId]) {
        next = {
          ...next,
          badges: {
            ...next.badges,
            [badge.badgeId]: {
              badgeId: badge.badgeId,
              exerciseId: exercise.exercise_id,
              tier: badge.tier,
              unlockedAt: new Date().toISOString(),
              isShowcased: false,
            },
          },
        };
        unlockedBadgeIds.push(badge.badgeId);
      }
    }
  }

  const goalIds: GoalId[] = [profile.activeGoal, ...profile.secondaryGoals];
  const nextExercise = getNextOnPath(goalIds, exerciseId, next);

  return { progress: next, masteredExerciseIds, unlockedBadgeIds, xpEarned, nextExercise };
}

/**
 * Whether the athlete is allowed to attempt the next node without having
 * completed the current one.
 */
export function canTryNextLevel(
  exercise: Exercise,
  profile: UserProfile,
  nextExercise: Exercise | undefined
): { allowed: boolean; reason?: string } {
  if (!nextExercise) return { allowed: false, reason: 'No further nodes on this path.' };
  if (profile.under18Mode) {
    return {
      allowed: false,
      reason: 'Under-18 safety mode requires each level to be logged before moving on.',
    };
  }
  if (nextExercise.is_straight_arm_tendon_intensive) {
    return {
      allowed: false,
      reason: 'This next level is straight-arm tendon intensive and must be earned first.',
    };
  }
  if (nextExercise.equipment_required.includes('rings')) {
    return {
      allowed: false,
      reason: 'Inverted progressions cannot be skipped.',
    };
  }
  return { allowed: true };
}

/* ------------------------------------------------------------------ */
/* Track helpers                                                       */
/* ------------------------------------------------------------------ */

export const TRACK_ORDER: MovementPattern[] = [
  'wrist_prep',
  'push',
  'pull',
  'core',
  'legs',
];

export function getTrackCompletion(
  progress: ProgressState,
  pattern: MovementPattern
): { completed: number; total: number; percent: number } {
  const exercises = getExercisesByPattern(pattern);
  const completed = exercises.filter((exercise) =>
    isMastered(progress, exercise.exercise_id)
  ).length;
  return {
    completed,
    total: exercises.length,
    percent: exercises.length === 0 ? 0 : completed / exercises.length,
  };
}

export interface TrackNode {
  exercise: Exercise;
  status: 'mastered' | 'active' | 'locked';
  /** The F → S rank of this exercise. */
  rank: RankInfo;
}

export function getTrackNodes(
  progress: ProgressState,
  pattern: MovementPattern
): TrackNode[] {
  return getExercisesByPattern(pattern).map((exercise) => {
    const entry = progress.exerciseProgress[exercise.exercise_id];
    const prerequisitesMet = exercise.prerequisite_ids.every((id) =>
      isPrerequisiteSatisfied(progress, id)
    );
    const status: TrackNode['status'] = entry?.mastered
      ? 'mastered'
      : prerequisitesMet
        ? 'active'
        : 'locked';
    return { exercise, status, rank: levelToRank(exercise.level) };
  });
}
