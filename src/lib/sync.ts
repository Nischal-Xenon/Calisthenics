import { getSupabase } from './supabase';
import {
  BadgeProgress,
  ExerciseProgress,
  ProgressState,
  UserProfile,
} from './progress';
import { getBadgeDefinition } from './badges';
import { getExerciseById } from '../data/exercises';

/**
 * Offline-first synchronisation.
 *
 * Every write lands in AsyncStorage immediately; the Supabase mirror is
 * best-effort and never blocks the UI. Rows are upserted so a retry can never
 * duplicate progress, and XP events carry a unique `event_id` so network
 * retries never double-count XP.
 */

export interface SyncResult {
  ok: boolean;
  error?: string;
}

function toProfileRow(profile: UserProfile, userId: string) {
  return {
    id: userId,
    display_name: profile.displayName,
    age: profile.age,
    height_cm: profile.heightCm,
    weight_kg: profile.weightKg,
    sex: profile.sex,
    country_code: profile.countryCode,
    timezone: profile.timezone,
    locked_timezone: profile.lockedTimezone,
    unit_preference: profile.unitPreference,
    active_goal: profile.activeGoal,
    secondary_goals: profile.secondaryGoals,
    total_xp: 0,
    under18_mode: profile.under18Mode,
    parq_completed_at: profile.parQPlusCompletedAt,
    parq_has_red_flag: profile.parqHasRedFlag,
    parq_answers: profile.parQPlusAnswers,
    active_pain_tags: profile.activePainTags,
    equipment: profile.equipment,
    training_days_per_week: profile.trainingDaysPerWeek,
    session_duration_minutes: profile.sessionDurationMinutes,
    showcased_badge_ids: profile.showcasedBadgeIds,
    onboarding_completed: profile.onboardingCompleted,
    calibrated_step_length_cm: profile.calibratedStepLengthCm,
    friend_code: profile.friendCode,
    updated_at: new Date().toISOString(),
  };
}

export async function syncProfile(
  userId: string,
  profile: UserProfile,
  totalXp: number,
  streak?: { currentStreak: number; freezeTokens: number },
  options?: { xpChanged?: boolean }
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const row = {
    ...toProfileRow(profile, userId),
    total_xp: totalXp,
    ...(streak
      ? {
          streak_count: streak.currentStreak,
          streak_freezes: streak.freezeTokens,
        }
      : {}),
    // Leaderboard tie-breaker: the moment the athlete last gained XP.
    // Only written when XP actually changed, so an unrelated profile edit
    // never rewrites the achievement timestamp.
    ...(options?.xpChanged ? { xp_achieved_at: new Date().toISOString() } : {}),
  };

  const { error } = await supabase.from('profiles').upsert(row, { onConflict: 'id' });

  if (error) {
    // A locally generated friend code can collide with an existing one.
    // Retry without it — the server-side code is then used instead.
    if (error.code === '23505') {
      const { friend_code: _ignored, ...withoutCode } = row;
      const retry = await supabase
        .from('profiles')
        .upsert(withoutCode, { onConflict: 'id' });
      return retry.error ? { ok: false, error: retry.error.message } : { ok: true };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

/** Pushes the athlete's daily step log for a calendar day. */
export async function syncDailySteps(
  userId: string,
  log: {
    date: string;
    steps: number;
    distanceKm: number;
    source: string;
    flagged: boolean;
  }
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const { error } = await supabase.from('daily_step_logs').upsert(
    {
      user_id: userId,
      log_date: log.date,
      steps: log.steps,
      distance_km: log.distanceKm,
      source: log.source,
      flagged: log.flagged,
    },
    { onConflict: 'user_id,log_date' }
  );
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function syncExerciseProgress(
  userId: string,
  progress: ProgressState
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const rows = Object.values(progress.exerciseProgress).map((entry: ExerciseProgress) => {
    const exercise = getExerciseById(entry.exerciseId);
    return {
      user_id: userId,
      exercise_id: entry.exerciseId,
      status: entry.mastered ? 'mastered' : entry.status === 'locked' ? 'locked' : 'active',
      current_target_sets: entry.currentTargetSets,
      current_target_reps: entry.currentTargetReps,
      current_target_hold_seconds: entry.currentTargetHoldSeconds,
      best_sets: entry.bestSets,
      best_reps: entry.bestReps,
      best_hold_seconds: entry.bestHoldSeconds,
      times_completed: entry.timesCompleted,
      mastery_xp: entry.masteryXp,
      skipped_via_test: entry.skippedViaTest,
      updated_at: new Date().toISOString(),
      difficulty_tier: exercise?.difficulty_tier ?? 'easy',
    };
  });

  if (rows.length === 0) return { ok: true };

  const { error } = await supabase
    .from('user_exercise_progress')
    .upsert(rows, { onConflict: 'user_id,exercise_id' });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function syncBadges(
  userId: string,
  progress: ProgressState
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const rows = Object.values(progress.badges).map((badge: BadgeProgress) => ({
    user_id: userId,
    badge_id: badge.badgeId,
    exercise_id: badge.exerciseId,
    tier: badge.tier,
    unlocked_at: badge.unlockedAt,
    is_showcased: badge.isShowcased,
  }));

  if (rows.length === 0) return { ok: true };

  const { error } = await supabase
    .from('user_badges')
    .upsert(rows, { onConflict: 'user_id,badge_id' });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Pushes XP events. `event_id` is unique per (user, event) so a retry is a
 * no-op on the server and can never double-count.
 */
export async function syncXpEvents(
  userId: string,
  progress: ProgressState
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const rows = progress.xpEventIds.map((eventId) => ({
    user_id: userId,
    event_id: eventId,
    amount: progress.xpEventAmounts?.[eventId] ?? 0,
    created_at: new Date().toISOString(),
  }));

  if (rows.length === 0) return { ok: true };

  const { error } = await supabase
    .from('xp_events')
    .upsert(rows, { onConflict: 'user_id,event_id', ignoreDuplicates: true });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Pulls the server copy of the athlete's rows back into local state. */
export async function fetchRemoteState(
  userId: string
): Promise<{ profile?: Partial<UserProfile>; totalXp?: number } | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;

  return {
    totalXp: typeof data.total_xp === 'number' ? data.total_xp : undefined,
    profile: {
      displayName: data.display_name ?? undefined,
      age: data.age ?? undefined,
      heightCm: data.height_cm ?? undefined,
      weightKg: data.weight_kg ?? undefined,
      sex: data.sex ?? undefined,
      countryCode: data.country_code ?? undefined,
      timezone: data.timezone ?? undefined,
      lockedTimezone: data.locked_timezone ?? undefined,
      unitPreference: data.unit_preference ?? undefined,
      activeGoal: data.active_goal ?? undefined,
      secondaryGoals: data.secondary_goals ?? undefined,
      under18Mode: data.under18_mode ?? undefined,
      parQPlusCompletedAt: data.parq_completed_at ?? undefined,
      parqHasRedFlag: data.parq_has_red_flag ?? undefined,
      parQPlusAnswers: data.parq_answers ?? undefined,
      activePainTags: data.active_pain_tags ?? undefined,
      equipment: data.equipment ?? undefined,
      trainingDaysPerWeek: data.training_days_per_week ?? undefined,
      sessionDurationMinutes: data.session_duration_minutes ?? undefined,
      showcasedBadgeIds: data.showcased_badge_ids ?? undefined,
      onboardingCompleted: data.onboarding_completed ?? undefined,
      calibratedStepLengthCm: data.calibrated_step_length_cm ?? undefined,
      friendCode: data.friend_code ?? undefined,
    },
  };
}

/**
 * Marks a badge as showcased (or not) both locally and remotely.
 */
export async function setBadgeShowcased(
  userId: string,
  badgeId: string,
  showcased: boolean
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const { error } = await supabase
    .from('user_badges')
    .update({ is_showcased: showcased })
    .eq('user_id', userId)
    .eq('badge_id', badgeId);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Ensures the badge row exists before it can be showcased. */
export async function ensureBadgeRow(
  userId: string,
  exerciseId: string
): Promise<SyncResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const exercise = getExerciseById(exerciseId);
  if (!exercise) return { ok: false, error: 'unknown-exercise' };
  const badge = getBadgeDefinition(exercise);

  const { error } = await supabase.from('user_badges').upsert(
    {
      user_id: userId,
      badge_id: badge.badgeId,
      exercise_id: exercise.exercise_id,
      tier: badge.tier,
      unlocked_at: new Date().toISOString(),
      is_showcased: false,
    },
    { onConflict: 'user_id,badge_id' }
  );
  return error ? { ok: false, error: error.message } : { ok: true };
}
