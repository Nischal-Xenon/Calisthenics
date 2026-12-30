import {
  getActiveExercises,
  DifficultyTier,
  Exercise,
  getExerciseById,
} from '../data/exercises';
import { sha256 } from './hash';
import { RankInfo, levelToRank } from './ranks';

/**
 * A collectible badge is derived deterministically from the exercise it
 * represents — no image assets, no manual curation, no network lookup.
 *
 * The visual style comes from the exercise's F → S rank, so the medal colour
 * always matches the rank shown everywhere else in the app.
 */
export interface BadgeDefinition {
  /** Stable identifier persisted in `user_badges.badge_id`. */
  badgeId: string;
  exerciseId: string;
  exerciseName: string;
  movementPattern: string;
  /** The F → S rank derived from the exercise level. */
  rank: RankInfo;
  /** Difficulty tier, retained for the tier chip in the UI. */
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
 * Derives the medal palette from a rank colour. The rim uses the same rank
 * colour so the medal always matches the rank shown elsewhere in the app.
 */
export function getBadgeStyle(rank: RankInfo): BadgeStyle {
  return {
    primary: rank.color,
    secondary: darken(rank.color, 0.55),
    rim: lighten(rank.color, 0.25),
    glow: rank.color,
    label: rank.label,
  };
}

/** Converts a `#RRGGBB` hex colour into its RGB channels. */
function toRgb(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace('#', '');
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

/** Mixes a hex colour towards black by `amount` (0–1). */
export function darken(hex: string, amount: number): string {
  const { r, g, b } = toRgb(hex);
  const mix = (channel: number) => Math.round(channel * (1 - amount));
  return `#${[mix(r), mix(g), mix(b)]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Mixes a hex colour towards white by `amount` (0–1). */
export function lighten(hex: string, amount: number): string {
  const { r, g, b } = toRgb(hex);
  const mix = (channel: number) => Math.round(channel + (255 - channel) * amount);
  return `#${[mix(r), mix(g), mix(b)]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Converts a `#RRGGBB` hex colour into an `rgba(...)` string. */
export function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const badgeCache = new Map<string, BadgeDefinition>();

/** Builds (and memoises) the deterministic badge for an exercise. */
export function getBadgeDefinition(exercise: Exercise): BadgeDefinition {
  const cached = badgeCache.get(exercise.exercise_id);
  if (cached) return cached;

  const rank = levelToRank(exercise.level);
  const digest = sha256(
    [
      exercise.exercise_id,
      exercise.name,
      exercise.movement_pattern,
      rank.label,
      exercise.difficulty_tier,
    ].join('|')
  );

  const definition: BadgeDefinition = {
    badgeId: `badge_${exercise.exercise_id}`,
    exerciseId: exercise.exercise_id,
    exerciseName: exercise.name,
    movementPattern: exercise.movement_pattern,
    rank,
    tier: exercise.difficulty_tier,
    seed: Number.parseInt(digest.slice(0, 8), 16) >>> 0,
    title: `${exercise.name} ${rank.label}`,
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
  return getActiveExercises().map((exercise) => getBadgeDefinition(exercise));
}
