import rawDatabase from './exercises.json';

export type MovementPattern =
  | 'push'
  | 'pull'
  | 'core'
  | 'legs'
  | 'handstand_press'
  | 'bridges_mobility'
  | 'wrist_prep';

export type DifficultyTier = 'easy' | 'medium' | 'hard' | 'elite';

export type Equipment =
  | 'none'
  | 'wall'
  | 'elevated_surface'
  | 'pullup_bar'
  | 'parallel_bars'
  | 'rings'
  | 'resistance_band';

export type ContraindicationTag =
  | 'wrist_pain'
  | 'shoulder_impingement'
  | 'lower_back_pain'
  | 'knee_pain'
  | 'elbow_tendonitis'
  | 'hypertension_inversion';

export type JointName =
  | 'shoulder'
  | 'elbow'
  | 'wrist'
  | 'hip'
  | 'knee'
  | 'neck'
  | 'lower_back';

export interface MasteryCriteria {
  sets: number;
  reps: number | null;
  hold_seconds: number | null;
  rest_seconds: number;
  tempo: string;
}

export interface FormGuide {
  breathing: string;
  setup_steps: string[];
  execution_cues: string[];
  muscles_to_feel: string;
  avoid_feeling: string;
}

export interface CommonMistake {
  mistake_id: string;
  title: string;
  why_it_matters: string;
  fix: string;
  broken_joints: JointName[];
}

export interface AnimationKeyframe {
  t: number;
  shoulder: number;
  elbow: number;
  wrist: number;
  hip: number;
  knee: number;
}

export interface MistakeAnimation {
  mistake_id: string;
  highlight_joints: JointName[];
  override: Partial<Record<'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee', number>>;
}

export interface ExerciseAnimation {
  view: 'front' | 'side';
  prop: 'floor' | 'wall' | 'box' | 'bar';
  cycle_ms: number;
  highlight_joints: JointName[];
  keyframes: AnimationKeyframe[];
  mistake_animations: MistakeAnimation[];
}

export interface Exercise {
  exercise_id: string;
  name: string;
  movement_pattern: MovementPattern;
  level: number;
  difficulty_tier: DifficultyTier;
  base_xp: number;
  primary_muscles: string[];
  secondary_muscles: string[];
  equipment_required: Equipment[];
  prerequisite_ids: string[];
  joint_friendly_alt_ids: string[];
  contraindication_tags: ContraindicationTag[];
  is_straight_arm_tendon_intensive: boolean;
  age_safe_under_18: boolean;
  mastery_criteria: MasteryCriteria;
  skip_test_description: string;
  form_guide: FormGuide;
  common_mistakes: CommonMistake[];
  animation: ExerciseAnimation;
}

export interface ExerciseDatabase {
  schema_version: string;
  description: string;
  allowed_enums: {
    movement_pattern: MovementPattern[];
    difficulty_tier: DifficultyTier[];
    equipment_required: Equipment[];
    contraindication_tags: ContraindicationTag[];
  };
  exercises: Exercise[];
}

export const database = rawDatabase as unknown as ExerciseDatabase;

export const ALL_EXERCISES: Exercise[] = database.exercises;

export const MOVEMENT_PATTERNS: MovementPattern[] = database.allowed_enums.movement_pattern;

export const EQUIPMENT_OPTIONS: Equipment[] = database.allowed_enums.equipment_required;

export const CONTRAINDICATION_TAGS: ContraindicationTag[] =
  database.allowed_enums.contraindication_tags;

/** The five progressive tracks surfaced in the Skill Tree tab. */
export const TRACKS: MovementPattern[] = ['wrist_prep', 'push', 'pull', 'core', 'legs'];

export const TRACK_LABELS: Record<MovementPattern, string> = {
  wrist_prep: 'Wrist Prep',
  push: 'Push',
  pull: 'Pull',
  core: 'Core',
  legs: 'Legs',
  handstand_press: 'Handstand & Press',
  bridges_mobility: 'Bridges & Mobility',
};

export function getExerciseById(id: string): Exercise | undefined {
  return ALL_EXERCISES.find((exercise) => exercise.exercise_id === id);
}

export function getExercisesByPattern(pattern: MovementPattern): Exercise[] {
  return ALL_EXERCISES.filter((exercise) => exercise.movement_pattern === pattern)
    .sort((a, b) => a.level - b.level);
}

export function getExercisesByEquipment(equipment: Equipment): Exercise[] {
  return ALL_EXERCISES.filter((exercise) => exercise.equipment_required.includes(equipment));
}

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

export function getPrerequisites(exercise: Exercise): Exercise[] {
  return exercise.prerequisite_ids
    .map((id) => getExerciseById(id))
    .filter((value): value is Exercise => Boolean(value));
}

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
  activePainTags: ContraindicationTag[]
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
  activePainTags: ContraindicationTag[]
): boolean {
  return exercise.contraindication_tags.some((tag) => activePainTags.includes(tag));
}
