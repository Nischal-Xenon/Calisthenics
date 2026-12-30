import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import { ContraindicationTag, Exercise, getExerciseById } from '../data/exercises';
import {
  AdvanceResult,
  AssignedSession,
  CompletionChoice,
  DailyQuest,
  GoalId,
  ProgressState,
  SetLog,
  UserProfile,
  advanceToNextLevel,
  createExerciseProgress,
  defaultProgress,
  emptyProfile,
  getAssignedSession,
  getDailyQuests,
  getSwapTarget,
  increaseTarget,
  localDateKey,
  recordSession,
  todayKey,
} from '../lib/progress';
import { StorageKeys, localStore, readJson, writeJson } from '../lib/storage';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import {
  fetchRemoteState,
  setBadgeShowcased,
  syncBadges,
  syncExerciseProgress,
  syncProfile,
  syncXpEvents,
} from '../lib/sync';

export type AuthMode = 'loading' | 'signed-out' | 'signed-in';

export interface AppStateValue {
  hydrated: boolean;
  authMode: AuthMode;
  userId: string | null;
  email: string | null;
  /** True when the athlete chose the local (offline) preview path. */
  localPreview: boolean;
  supabaseAvailable: boolean;
  /** Enters the app without a Supabase session (local preview mode). */
  startLocalPreview: (displayName?: string) => void;

  profile: UserProfile;
  progress: ProgressState;

  assigned: AssignedSession;
  quests: DailyQuest[];
  todayKey: string;

  updateProfile: (patch: Partial<UserProfile>) => void;
  togglePainTag: (tag: ContraindicationTag) => void;
  setActiveGoal: (goal: GoalId) => void;
  toggleSecondaryGoal: (goal: GoalId) => void;
  completeOnboarding: (patch: Partial<UserProfile>) => void;

  logExercise: (exerciseId: string, log: SetLog) => void;
  completeSession: (exerciseIds: string[]) => void;
  applyCompletionChoice: (
    exerciseId: string,
    choice: CompletionChoice,
    options?: { skipTest?: boolean; skipTestPassed?: boolean }
  ) => AdvanceResult;
  swapExercise: (exerciseId: string) => Exercise | null;
  markMastered: (exerciseId: string) => void;
  toggleShowcase: (badgeId: string) => void;
  resetProgress: () => void;

  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AppStateContext = createContext<AppStateValue | null>(null);

const LOCAL_PREVIEW_KEY = 'calisthenics.localPreview.v1';

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [progress, setProgress] = useState<ProgressState>(defaultProgress);

  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileRef = useRef<UserProfile>(emptyProfile);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  /* -------------------------------------------------------------- */
  /* Hydration                                                        */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;

    const hydrate = async (): Promise<void> => {
      const [storedProfile, storedProgress, previewFlag] = await Promise.all([
        readJson<UserProfile>(localStore, StorageKeys.profile, emptyProfile),
        readJson<ProgressState>(localStore, StorageKeys.progress, defaultProgress),
        readJson<boolean>(localStore, LOCAL_PREVIEW_KEY, false),
      ]);

      if (cancelled) return;

      setProfile({ ...emptyProfile, ...storedProfile });
      setProgress({ ...defaultProgress, ...storedProgress });
      setLocalPreview(previewFlag === true);

      const supabase = getSupabase();
      if (!supabase) {
        // No Supabase configured: the athlete picks local preview on the auth
        // screen, so we still send them there.
        setAuthMode('signed-out');
        setHydrated(true);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (cancelled) return;

      const session = data.session;
      if (session?.user) {
        setUserId(session.user.id);
        setEmail(session.user.email ?? null);
        setAuthMode('signed-in');

        const remote = await fetchRemoteState(session.user.id);
        if (remote && !cancelled) {
          setProfile((current) => ({ ...current, ...remote.profile }));
          if (typeof remote.totalXp === 'number') {
            setProgress((current) => ({
              ...current,
              totalXp: Math.max(current.totalXp, remote.totalXp as number),
            }));
          }
        }
      } else {
        setAuthMode('signed-out');
      }

      setHydrated(true);
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  /* -------------------------------------------------------------- */
  /* Supabase session listener                                       */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    const { data } = supabase.auth.onAuthStateChange((_event, session: Session | null) => {
      if (session?.user) {
        setUserId(session.user.id);
        setEmail(session.user.email ?? null);
        setAuthMode('signed-in');
      } else {
        setUserId(null);
        setEmail(null);
        setAuthMode('signed-out');
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, []);

  /* -------------------------------------------------------------- */
  /* Persistence (always local, first)                               */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    if (!hydrated) return;
    void writeJson(localStore, StorageKeys.profile, profile);
  }, [profile, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void writeJson(localStore, StorageKeys.progress, progress);
  }, [progress, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void writeJson(localStore, LOCAL_PREVIEW_KEY, localPreview);
  }, [localPreview, hydrated]);

  /* -------------------------------------------------------------- */
  /* Background sync to Supabase                                      */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    if (!hydrated || !userId) return;

    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      void (async () => {
        await syncProfile(userId, profile, progress.totalXp);
        await syncExerciseProgress(userId, progress);
        await syncBadges(userId, progress);
        await syncXpEvents(userId, progress);
      })();
    }, 1200);

    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
  }, [hydrated, userId, profile, progress]);

  /* -------------------------------------------------------------- */
  /* Derived values                                                   */
  /* -------------------------------------------------------------- */

  const activeDateKey = useMemo(
    () => todayKey(profile.timezone),
    [profile.timezone]
  );

  const assigned = useMemo(
    () => getAssignedSession(profile, progress, activeDateKey),
    [profile, progress, activeDateKey]
  );

  const quests = useMemo(
    () =>
      getDailyQuests(
        userId ?? 'local-preview',
        activeDateKey,
        profile.timezone,
        progress
      ),
    [userId, activeDateKey, profile.timezone, progress]
  );

  /* -------------------------------------------------------------- */
  /* Actions                                                          */
  /* -------------------------------------------------------------- */

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((current) => {
      const next = { ...current, ...patch };
      if (next.age !== null && next.age < 18) next.under18Mode = true;
      return next;
    });
  }, []);

  const completeOnboarding = useCallback((patch: Partial<UserProfile>) => {
    setProfile((current) => {
      const next = { ...current, ...patch, onboardingCompleted: true };
      if (next.age !== null && next.age < 18) next.under18Mode = true;
      return next;
    });
  }, []);

  const togglePainTag = useCallback((tag: ContraindicationTag) => {
    setProfile((current) => {
      const active = current.activePainTags.includes(tag);
      return {
        ...current,
        activePainTags: active
          ? current.activePainTags.filter((value) => value !== tag)
          : [...current.activePainTags, tag],
      };
    });
  }, []);

  const setActiveGoal = useCallback((goal: GoalId) => {
    setProfile((current) => ({ ...current, activeGoal: goal }));
  }, []);

  const toggleSecondaryGoal = useCallback((goal: GoalId) => {
    setProfile((current) => {
      const active = current.secondaryGoals.includes(goal);
      return {
        ...current,
        secondaryGoals: active
          ? current.secondaryGoals.filter((value) => value !== goal)
          : [...current.secondaryGoals, goal],
      };
    });
  }, []);

  const logExercise = useCallback((exerciseId: string, log: SetLog) => {
    setProgress((current) => {
      const result = recordSession(current, [{ exerciseId, log }], todayKey());
      return result.progress;
    });
  }, []);

  const completeSession = useCallback((exerciseIds: string[]) => {
    setProgress((current) => {
      const entries = exerciseIds.map((exerciseId) => ({
        exerciseId,
        log: { sets: 3, reps: 10, holdSeconds: 30 },
      }));
      return recordSession(current, entries, todayKey()).progress;
    });
  }, []);

  const applyCompletionChoice = useCallback(
    (
      exerciseId: string,
      choice: CompletionChoice,
      options: { skipTest?: boolean; skipTestPassed?: boolean } = {}
    ): AdvanceResult => {
      // Computed eagerly (outside the state updater) so callers can read the
      // result synchronously — e.g. to show the badge-unlocked banner.
      const result =
        choice === 'increase'
          ? {
              progress: increaseTarget(progress, exerciseId),
              masteredExerciseIds: [] as string[],
              unlockedBadgeIds: [] as string[],
              xpEarned: 0,
              nextExercise: undefined,
            }
          : advanceToNextLevel(progress, exerciseId, profileRef.current, options);

      setProgress(result.progress);
      return result;
    },
    [progress]
  );

  const swapExercise = useCallback(
    (exerciseId: string): Exercise | null => {
      const exercise = getSwapTargetById(exerciseId, profile);
      return exercise;
    },
    [profile]
  );

  const markMastered = useCallback((exerciseId: string) => {
    setProgress((current) => {
      const entry = current.exerciseProgress[exerciseId];
      if (!entry) return current;
      return {
        ...current,
        exerciseProgress: {
          ...current.exerciseProgress,
          [exerciseId]: {
            ...entry,
            status: 'mastered',
            mastered: true,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const toggleShowcase = useCallback(
    (badgeId: string) => {
      setProfile((current) => {
        const isShown = current.showcasedBadgeIds.includes(badgeId);
        const next = isShown
          ? current.showcasedBadgeIds.filter((id) => id !== badgeId)
          : current.showcasedBadgeIds.length >= 6
            ? current.showcasedBadgeIds
            : [...current.showcasedBadgeIds, badgeId];

        if (!isShown && userId) {
          const exerciseId = badgeId.replace(/^badge_/, '');
          void setBadgeShowcased(userId, badgeId, true);
          void import('../lib/sync').then(({ ensureBadgeRow }) =>
            ensureBadgeRow(userId, exerciseId)
          );
        } else if (isShown && userId) {
          void setBadgeShowcased(userId, badgeId, false);
        }

        return { ...current, showcasedBadgeIds: next };
      });
    },
    [userId]
  );

  const resetProgress = useCallback(() => {
    setProgress(defaultProgress);
  }, []);

  const startLocalPreview = useCallback((displayName?: string) => {
    setLocalPreview(true);
    setAuthMode('signed-out');
    setProfile((current) => ({
      ...current,
      displayName: displayName?.trim() || current.displayName || 'Local Athlete',
    }));
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUserId(null);
    setEmail(null);
    setAuthMode('signed-out');
    setLocalPreview(true);
  }, []);

  const refreshSession = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      setUserId(data.session.user.id);
      setEmail(data.session.user.email ?? null);
      setAuthMode('signed-in');
    } else {
      setUserId(null);
      setAuthMode('signed-out');
    }
  }, []);

  const value = useMemo<AppStateValue>(
    () => ({
      hydrated,
      authMode,
      userId,
      email,
      localPreview,
      supabaseAvailable: isSupabaseConfigured,
      startLocalPreview,
      profile,
      progress,
      assigned,
      quests,
      todayKey: activeDateKey,
      updateProfile,
      togglePainTag,
      setActiveGoal,
      toggleSecondaryGoal,
      completeOnboarding,
      logExercise,
      completeSession,
      applyCompletionChoice,
      swapExercise,
      markMastered,
      toggleShowcase,
      resetProgress,
      signOut,
      refreshSession,
    }),
    [
      hydrated,
      authMode,
      userId,
      email,
      localPreview,
      startLocalPreview,
      profile,
      progress,
      assigned,
      quests,
      activeDateKey,
      updateProfile,
      togglePainTag,
      setActiveGoal,
      toggleSecondaryGoal,
      completeOnboarding,
      logExercise,
      completeSession,
      applyCompletionChoice,
      swapExercise,
      markMastered,
      toggleShowcase,
      resetProgress,
      signOut,
      refreshSession,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

function getSwapTargetById(exerciseId: string, profile: UserProfile): Exercise | null {
  const exercise = getExerciseById(exerciseId);
  if (!exercise) return null;
  return getSwapTarget(exercise, profile);
}

export function useAppState(): AppStateValue {
  const context = useContext(AppStateContext);
  if (!context) throw new Error('useAppState must be used within an AppStateProvider');
  return context;
}

/**
 * Convenience helper used by screens that need the athlete's local date key
 * in their locked timezone.
 */
export function useTodayKey(): string {
  const { profile } = useAppState();
  return localDateKey(new Date(), profile.timezone);
}

export { createExerciseProgress };
