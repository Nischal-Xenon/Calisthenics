import {
  ALL_EXERCISES,
  ContraindicationTag,
  Exercise,
  getExerciseById,
  getExercisesByPattern,
  getJointSafeAlternative,
  MovementPattern,
  TRACKS,
} from '../data/exercises';

export interface UserProfile {
  displayName: string;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  parQPlusCompleted: boolean;
  parQPlusAnswers: Record<string, boolean>;
  activePainTags: ContraindicationTag[];
  under18Mode: boolean;
}

export interface ExerciseProgress {
  exerciseId: string;
  masteryXp: number;
  timesCompleted: number;
  mastered: boolean;
}

export interface QuestProgress {
  questId: string;
  completed: boolean;
  progress: number;
  target: number;
}

export interface WorkoutSession {
  date: string;
  exerciseIds: string[];
  xpEarned: number;
  completed: boolean;
}

export interface ProgressState {
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  exerciseProgress: Record<string, ExerciseProgress>;
  quests: QuestProgress[];
  sessions: WorkoutSession[];
}

export const emptyProfile: UserProfile = {
  displayName: 'Athlete',
  age: null,
  heightCm: null,
  weightKg: null,
  parQPlusCompleted: false,
  parQPlusAnswers: {},
  activePainTags: [],
  under18Mode: false,
};

export const defaultProgress: ProgressState = {
  totalXp: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
  exerciseProgress: {},
  quests: [],
  sessions: [],
};

export function todayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function dayDifference(a: string, b: string): number {
  const first = new Date(`${a}T00:00:00Z`).getTime();
  const second = new Date(`${b}T00:00:00Z`).getTime();
  return Math.round((second - first) / 86400000);
}

/** XP required to advance from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return 100 + (level - 1) * 50;
}

export function levelFromXp(totalXp: number): { level: number; xpIntoLevel: number; xpForLevel: number } {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  let xpForLevel = xpForNextLevel(level);
  while (remaining >= xpForLevel) {
    remaining -= xpForLevel;
    level += 1;
    xpForLevel = xpForNextLevel(level);
  }
  return { level, xpIntoLevel: remaining, xpForLevel };
}

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  target: number;
  xpReward: number;
  icon: 'flame' | 'target' | 'star';
}

const QUEST_TEMPLATES: Omit<DailyQuest, 'id'>[] = [
  {
    title: 'Complete a full workout',
    description: 'Finish every exercise in today’s session.',
    target: 1,
    xpReward: 40,
    icon: 'flame',
  },
  {
    title: 'Mastery streak',
    description: 'Complete 3 exercises at full form today.',
    target: 3,
    xpReward: 25,
    icon: 'target',
  },
  {
    title: 'Form check',
    description: 'Review the form guide for 2 exercises.',
    target: 2,
    xpReward: 15,
    icon: 'star',
  },
];

/** Deterministic daily quests: same calendar day always yields the same quests. */
export function getDailyQuests(date: string = todayKey()): DailyQuest[] {
  const seed = date.split('-').reduce((acc, part) => acc + Number(part), 0);
  const firstIndex = seed % QUEST_TEMPLATES.length;
  const secondIndex = (seed + 1) % QUEST_TEMPLATES.length;
  const picked = [QUEST_TEMPLATES[firstIndex]];
  if (secondIndex !== firstIndex) picked.push(QUEST_TEMPLATES[secondIndex]);
  return picked.slice(0, 2).map((quest, index) => ({
    ...quest,
    id: `${date}-q${index + 1}`,
  }));
}

/**
 * Deterministic daily session: derived purely from the date and the user's
 * mastered exercises. No network, no AI, no randomness beyond a seeded shuffle.
 */
export function getDailyWorkout(
  date: string = todayKey(),
  masteredIds: string[] = []
): Exercise[] {
  const mastered = new Set(masteredIds);
  const pool = ALL_EXERCISES.filter((exercise) => {
    if (!exercise.age_safe_under_18) return false;
    return exercise.prerequisite_ids.every((id) => mastered.has(id) || id.startsWith('wrist_01'));
  });

  const fallback = pool.length > 0 ? pool : ALL_EXERCISES.filter((e) => e.age_safe_under_18);
  const ordered = [...fallback].sort((a, b) => a.level - b.level);

  const seed = date.split('-').reduce((acc, part) => acc + Number(part), 0);
  const picked: Exercise[] = [];
  for (let i = 0; i < Math.min(5, ordered.length); i += 1) {
    const index = (seed + i * 3) % ordered.length;
    const candidate = ordered[index];
    if (!picked.some((p) => p.exercise_id === candidate.exercise_id)) {
      picked.push(candidate);
    }
  }
  return picked;
}

export function resolveExerciseForProfile(
  exercise: Exercise,
  profile: UserProfile
): Exercise {
  if (profile.activePainTags.length === 0) return exercise;
  const clash = exercise.contraindication_tags.some((tag) =>
    profile.activePainTags.includes(tag)
  );
  if (!clash) return exercise;
  return getJointSafeAlternative(exercise, profile.activePainTags) ?? exercise;
}

export function getTrackCompletion(
  progress: ProgressState,
  pattern: MovementPattern
): { completed: number; total: number; percent: number } {
  const exercises = getExercisesByPattern(pattern);
  const total = exercises.length;
  const completed = exercises.filter(
    (exercise) => progress.exerciseProgress[exercise.exercise_id]?.mastered
  ).length;
  return {
    completed,
    total,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}

export function getTrackNodes(pattern: MovementPattern): Exercise[] {
  return getExercisesByPattern(pattern);
}

export function recordSession(
  progress: ProgressState,
  exerciseIds: string[],
  date: string
): ProgressState {
  const exerciseProgress = { ...progress.exerciseProgress };
  let xp = 0;

  for (const id of exerciseIds) {
    const exercise = getExerciseById(id);
    if (!exercise) continue;
    xp += exercise.base_xp;
    const previous = exerciseProgress[id];
    const gained = Math.round(exercise.base_xp * 0.4);
    exerciseProgress[id] = {
      exerciseId: id,
      masteryXp: (previous?.masteryXp ?? 0) + gained,
      timesCompleted: (previous?.timesCompleted ?? 0) + 1,
      mastered: (previous?.masteryXp ?? 0) + gained >= exercise.base_xp * 2,
    };
  }

  const alreadyLoggedToday = progress.sessions.some((session) => session.date === date);
  const dayGap = progress.lastActiveDate ? dayDifference(progress.lastActiveDate, date) : null;
  const currentStreak =
    dayGap === 0 ? progress.currentStreak : dayGap === 1 ? progress.currentStreak + 1 : 1;

  return {
    ...progress,
    totalXp: progress.totalXp + xp,
    currentStreak,
    longestStreak: Math.max(progress.longestStreak, currentStreak),
    lastActiveDate: date,
    exerciseProgress,
    sessions: alreadyLoggedToday
      ? progress.sessions
      : [...progress.sessions, { date, exerciseIds, xpEarned: xp, completed: true }],
  };
}

export function getTodaySession(progress: ProgressState, date: string = todayKey()) {
  return progress.sessions.find((session) => session.date === date);
}

export const TRACK_ORDER = TRACKS;
