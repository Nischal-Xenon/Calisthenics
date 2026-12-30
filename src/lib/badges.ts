import {
  ALL_EXERCISES,
  DifficultyTier,
  Exercise,
  getExerciseById,
} from '../data/exercises';
import { sha256 } from './hash';

/**
 * A collectible badge is derived deterministically from the exercise it
 * represents — no image assets, no manual curation, no network lookup.
 */
export interface BadgeDefinition {
  /** Stable identifier persisted in `user_badges.badge_id`. */
  badgeId: string;
  exerciseId: string;
  exerciseName: string;
  movementPattern: string;
  /** A–H+ grade derived from the exercise level. */
  grade: string;
  tier: DifficultyTier;
  /** Deterministic hue seed used to vary the medal artwork. */
  seed: number;
  /** Short deterministic title shown under the medal. */
  title: string;
}

export interface BadgeStyle {
  primary: string;
  secondary: string;
  rim: string;
  glow: string;
  label: string;
}

/**
 * Tier palette. Each tier pairs a vivid metal with a darker rim so the medal
 * still reads on the dark app background.
 */
export const BADGE_TIER_STYLES: Record<DifficultyTier, BadgeStyle> = {
  easy: {
    primary: '#22C55E',
    secondary: '#14532D',
    rim: '#4ADE80',
    glow: '#22C55E',
    label: 'Emerald',
  },
  medium: {
    primary: '#38BDF8',
    secondary: '#0C2A3D',
    rim: '#7DD3FC',
    glow: '#38BDF8',
    label: 'Cobalt',
  },
  hard: {
    primary: '#F59E0B',
    secondary: '#3B2A0C',
    rim: '#FCD34D',
    glow: '#F59E0B',
    label: 'Amber',
  },
  elite: {
    primary: '#A855F7',
    secondary: '#2E1065',
    rim: '#D8B4FE',
    glow: '#A855F7',
    label: 'Violet',
  },
};

const GRADE_TABLE: Record<number, string> = {
  1: 'A',
  2: 'A+',
  3: 'B',
  4: 'B+',
  5: 'C',
  6: 'C+',
  7: 'D',
  8: 'D+',
  9: 'E',
  10: 'E+',
  11: 'F',
  12: 'F+',
  13: 'G',
  14: 'G+',
  15: 'H',
  16: 'H+',
};

/**
 * Maps an internal level number onto its A–H+ grade.
 * Levels outside the table clamp to the nearest defined grade.
 */
export function levelToGrade(level: number): string {
  const clamped = Math.max(1, Math.min(16, Math.round(level)));
  return GRADE_TABLE[clamped];
}

const badgeCache = new Map<string, BadgeDefinition>();

/** Builds (and memoises) the deterministic badge for an exercise. */
export function getBadgeDefinition(exercise: Exercise): BadgeDefinition {
  const cached = badgeCache.get(exercise.exercise_id);
  if (cached) return cached;

  const grade = levelToGrade(exercise.level);
  const digest = sha256(
    [
      exercise.exercise_id,
      exercise.name,
      exercise.movement_pattern,
      grade,
      exercise.difficulty_tier,
    ].join('|')
  );

  const definition: BadgeDefinition = {
    badgeId: `badge_${exercise.exercise_id}`,
    exerciseId: exercise.exercise_id,
    exerciseName: exercise.name,
    movementPattern: exercise.movement_pattern,
    grade,
    tier: exercise.difficulty_tier,
    seed: Number.parseInt(digest.slice(0, 8), 16) >>> 0,
    title: `${exercise.name} ${grade}`,
  };

  badgeCache.set(exercise.exercise_id, definition);
  return definition;
}

export function getBadgeById(badgeId: string): BadgeDefinition | undefined {
  const exerciseId = badgeId.startsWith('badge_') ? badgeId.slice('badge_'.length) : '';
  const exercise = exerciseId ? getExerciseById(exerciseId) : undefined;
  return exercise ? getBadgeDefinition(exercise) : undefined;
}

/** Every badge that exists in the database, in stable exercise order. */
export function getAllBadgeDefinitions(): BadgeDefinition[] {
  return ALL_EXERCISES.map((exercise) => getBadgeDefinition(exercise));
}

export function getBadgeStyle(tier: DifficultyTier): BadgeStyle {
  return BADGE_TIER_STYLES[tier] ?? BADGE_TIER_STYLES.easy;
}
