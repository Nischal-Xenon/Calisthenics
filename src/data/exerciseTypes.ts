/**
 * Exercise types and the small static enumerations that describe the
 * catalog. This module contains **no data** — the catalog itself lives in
 * Supabase (`public.exercises`) and is reached through
 * `src/data/exerciseStore.ts`.
 */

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

/** The movement patterns an athlete can train. */
export const MOVEMENT_PATTERNS: MovementPattern[] = [
  'push',
  'pull',
  'core',
  'legs',
  'handstand_press',
  'bridges_mobility',
  'wrist_prep',
];

/** The equipment an exercise can require. */
export const EQUIPMENT_OPTIONS: Equipment[] = [
  'none',
  'wall',
  'elevated_surface',
  'pullup_bar',
  'parallel_bars',
  'rings',
  'resistance_band',
];

/** The contraindication tags an exercise can carry. */
export const CONTRAINDICATION_TAGS: ContraindicationTag[] = [
  'wrist_pain',
  'shoulder_impingement',
  'lower_back_pain',
  'knee_pain',
  'elbow_tendonitis',
  'hypertension_inversion',
];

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
