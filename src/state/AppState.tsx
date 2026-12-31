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
import { router } from 'expo-router';

import { DEFAULT_NETWORK_TIMEOUT_MS, withTimeout } from '../lib/timeout';

import { ContraindicationTag, Exercise, getExerciseById } from '../data/exercises';
import {
  CatalogSource,
  NextLevelResult,
  cacheAssignedExercises,
  getCatalogAlternatives,
  getCatalogState,
  hydrateExerciseStore,
  isOfflinePreview,
  loadNextLevel,
  refreshCatalogFromServer,
  subscribeToExerciseStore,
} from '../data/exerciseStore';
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
  claimStepQuestXp,
  createExerciseProgress,
  defaultProgress,
  emptyProfile,
  getAssignedSession,
  getCreditedSteps,
  getDailyQuests,
  getSwapTarget,
  increaseTarget,
  localDateKey,
  recordSessionSplit,
  recordStepActivity,
  todayKey,
} from '../lib/progress';
import { StorageKeys, localStore, readJson, writeJson } from '../lib/storage';
import {
  ActiveSession,
  clearActiveSession,
  readActiveSession,
  writeActiveSession,
} from '../lib/session';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import { generateFriendCode } from '../lib/leaderboard';
import {
  fetchRemoteState,
  setBadgeShowcased,
  syncBadges,
  syncDailySteps,
  syncExerciseProgress,
  syncProfile,
  syncXpEvents,
} from '../lib/sync';
import {
  StepProvider,
  StepReading,
  StepSource,
  accumulateReading,
  createPedometerProvider,
  effectiveStepLengthCm,
  emptyAccumulator,
  stepsToDistanceKm,
} from '../lib/steps';

export type AuthMode = 'loading' | 'signed-out' | 'signed-in';

/** Live step activity for the athlete's current local day. */
export interface StepTrackingState {
  /** Raw steps observed today (may exceed the XP cap). */
  steps: number;
  /** Steps that qualify for XP (capped at 15,000/day). */
  creditedSteps: number;
  /** Distance travelled today. */
  distanceKm: number;
  /** Where the steps came from. */
  source: StepSource;
  /** True when an impossible velocity spike was rejected. */
  flagged: boolean;
  /** True when the OS granted pedometer access. */
  permitted: boolean;
  /** True when a hardware pedometer is actually reachable. */
  available: boolean;
  /** True when the day has been logged. */
  claimed: boolean;
}

export interface AppStateValue {
  hydrated: boolean;
  authMode: AuthMode;
  userId: string | null;
  email: string | null;
  /** True when the athlete chose the local (offline) preview path. */
  localPreview: boolean;
  supabaseAvailable: boolean;
  /** Where the exercise catalog currently comes from (server/cache/local). */
  catalogSource: CatalogSource;
  /** True when the app runs without Supabase credentials. */
  offlinePreview: boolean;
  /** Enters the app without a Supabase session (local preview mode). */
  startLocalPreview: (displayName?: string) => void;

  profile: UserProfile;
  progress: ProgressState;

  assigned: AssignedSession;
  quests: DailyQuest[];
  todayKey: string;

  /** The in-progress guided session, persisted after every logged set. */
  activeSession: ActiveSession | null;
  /** Stores (or updates) the in-progress guided session. */
  setActiveSession: (session: ActiveSession | null) => void;

  /** Live step activity for today. */
  steps: StepTrackingState;
  /** Requests pedometer permission and starts tracking. */
  enableStepTracking: () => Promise<void>;
  /** Claims the daily step quest XP (idempotent). */
  claimStepQuest: (quest: DailyQuest) => { xpEarned: number; claimed: boolean };
  /** Saves a calibrated step length (cm) to the profile. */
  setCalibratedStepLength: (cm: number | null) => void;

  updateProfile: (patch: Partial<UserProfile>) => void;
  togglePainTag: (tag: ContraindicationTag) => void;
  setActiveGoal: (goal: GoalId) => void;
  toggleSecondaryGoal: (goal: GoalId) => void;
  completeOnboarding: (patch: Partial<UserProfile>) => void;

  /**
   * Commits a session in two buckets: exercises whose required sets were
   * really logged (worth XP) and partially completed ones (saved locally,
   * worth no XP at all).
   */
  commitSessionSplit: (
    completed: { exerciseId: string; log: SetLog }[],
    partial: { exerciseId: string; log: SetLog }[],
    date?: string,
    durationSeconds?: number
  ) => { xpEarned: number; masteredExerciseIds: string[]; unlockedBadgeIds: string[] };
  applyCompletionChoice: (
    exerciseId: string,
    choice: CompletionChoice,
    options?: { skipTest?: boolean; skipTestPassed?: boolean }
  ) => AdvanceResult;
  swapExercise: (exerciseId: string) => Exercise | null;
  /**
   * Online-gated "Move to Next Level": loads the next node from Supabase.
   * When the server cannot be reached nothing is unlocked and the caller
   * shows the offline notice.
   */
  requestNextLevel: (exerciseId: string) => Promise<NextLevelResult>;
  markMastered: (exerciseId: string) => void;
  toggleShowcase: (badgeId: string) => void;
  resetProgress: () => void;

  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AppStateContext = createContext<AppStateValue | null>(null);

const LOCAL_PREVIEW_KEY = 'calisthenics.localPreview.v1';

/**
 * Hard deadline for the whole start-up hydration. Past this point the app
 * renders anyway with whatever it has (the local caches are enough).
 */
const HYDRATION_DEADLINE_MS = 10000;

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState(false);
  const [catalogSource, setCatalogSource] = useState<CatalogSource>(
    getCatalogState().source
  );

  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [progress, setProgress] = useState<ProgressState>(defaultProgress);
  const [activeSession, setActiveSessionState] = useState<ActiveSession | null>(null);

  // Step tracking -----------------------------------------------------
  const stepProviderRef = useRef<StepProvider>(createPedometerProvider());
  const accumulatorRef = useRef(emptyAccumulator());
  const lastReadingRef = useRef<StepReading | null>(null);
  const [stepSource, setStepSource] = useState<StepSource>('manual_unavailable');
  const [stepPermitted, setStepPermitted] = useState(false);
  const [stepAvailable, setStepAvailable] = useState(false);

  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The total XP last pushed to the server, so `xp_achieved_at` only moves on real gains. */
  const lastSyncedXpRef = useRef<number | null>(null);
  const profileRef = useRef<UserProfile>(emptyProfile);
  /** The latest progress snapshot, so session commits always use fresh data. */
  const progressRef = useRef<ProgressState>(defaultProgress);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  /* -------------------------------------------------------------- */
  /* Hydration                                                        */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false;

    /**
     * The start-up is split in two halves:
     *
     * 1. `hydrateFromDisk()` reads everything the app needs to *render* from
     *    local storage. It is fast and cannot fail, so `hydrated` flips as
     *    soon as it is done and the UI leaves the splash screen.
     * 2. `resolveAuth()` talks to Supabase. It runs in the background and is
     *    time-boxed, so a hanging request (or a missing `public.exercises`
     *    table) can never keep the app on the splash screen.
     */
    const hydrate = async (): Promise<void> => {
      try {
        // A watchdog: even if a single await below never settles, the app
        // still leaves the splash screen.
        await withTimeout(
          hydrateFromDisk(),
          HYDRATION_DEADLINE_MS,
          undefined
        );
      } catch {
        // A broken local read must never keep the app on the splash screen.
      } finally {
        if (!cancelled) setHydrated(true);
      }

      // The network half runs *after* the UI is already usable.
      try {
        await withTimeout(
          resolveAuth(),
          HYDRATION_DEADLINE_MS,
          undefined
        );
      } catch {
        // The offline/local state stays authoritative.
      } finally {
        if (!cancelled) setAuthMode((current) => (current === 'loading' ? 'signed-out' : current));
      }
    };

    /**
     * The offline half of the start-up: everything the app needs to render
     * comes from local storage, so it always succeeds.
     */
    const hydrateFromDisk = async (): Promise<void> => {
      const [storedProfile, storedProgress, previewFlag] = await Promise.all([
        readJson<UserProfile>(localStore, StorageKeys.profile, emptyProfile),
        readJson<ProgressState>(localStore, StorageKeys.progress, defaultProgress),
        readJson<boolean>(localStore, LOCAL_PREVIEW_KEY, false),
      ]);

      const storedSession = await readActiveSession();

      // The exercise store reads the offline caches from disk first, so the
      // assigned workout is available before any network call happens.
      await hydrateExerciseStore();

      if (cancelled) return;

      const mergedProfile: UserProfile = { ...emptyProfile, ...storedProfile };
      // A friend code is generated locally so the athlete always has a
      // shareable handle, even offline. The server enforces uniqueness.
      if (!mergedProfile.friendCode) {
        mergedProfile.friendCode = generateFriendCode();
      }
      setProfile(mergedProfile);
      setProgress({ ...defaultProgress, ...storedProgress });
      setLocalPreview(previewFlag === true);
      // A session that was interrupted (app closed mid-workout) is restored so
      // the Today tab can offer "Resume Session" instead of losing the sets.
      setActiveSessionState(storedSession);
    };

    /**
     * The network half of the start-up: the Supabase session, the remote
     * profile and the server-side exercise catalog.
     *
     * Every step is time-boxed and best-effort — the local state is already
     * on screen by the time this runs.
     */
    const resolveAuth = async (): Promise<void> => {
      const supabase = getSupabase();
      if (!supabase) {
        // No Supabase configured: the athlete picks local preview on the auth
        // screen, so we still send them there.
        setAuthMode('signed-out');
        return;
      }

      // The session lookup is time-boxed: on a flaky connection it can hang
      // indefinitely, and the app must still start (offline) in that case.
      const sessionData = await withTimeout<{ session: Session | null } | null>(
        supabase.auth.getSession(),
        DEFAULT_NETWORK_TIMEOUT_MS,
        null
      );
      if (cancelled) return;

      const session = sessionData?.session ?? null;
      if (session?.user) {
        setUserId(session.user.id);
        setEmail(session.user.email ?? null);
        setAuthMode('signed-in');

        // The remote profile is a nice-to-have: the local copy already works.
        const remote = await withTimeout<
          { profile?: Partial<UserProfile>; totalXp?: number } | null
        >(fetchRemoteState(session.user.id), DEFAULT_NETWORK_TIMEOUT_MS, null);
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

      // Best-effort catalog refresh — a failure (or a timeout) keeps the
      // cached/offline copy and never blocks the start-up.
      await withTimeout(
        refreshCatalogFromServer(),
        DEFAULT_NETWORK_TIMEOUT_MS,
        false
      );
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  /* -------------------------------------------------------------- */
  /* Exercise store subscription                                      */
  /* -------------------------------------------------------------- */

  useEffect(() => {
    const unsubscribe = subscribeToExerciseStore(() => {
      setCatalogSource(getCatalogState().source);
    });
    return unsubscribe;
  }, []);

  // The catalog is only readable by authenticated users, so it is (re)loaded
  // whenever a session appears.
  useEffect(() => {
    if (!hydrated || authMode !== 'signed-in') return;
    void refreshCatalogFromServer();
  }, [hydrated, authMode, userId]);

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

  const activeDateKey = useMemo(
    () => todayKey(profile.timezone),
    [profile.timezone]
  );


  useEffect(() => {
    if (!hydrated || !userId) return;

    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      void (async () => {
        await syncProfile(
          userId,
          profile,
          progress.totalXp,
          {
            currentStreak: progress.currentStreak,
            freezeTokens: progress.freezeTokens,
          },
          { xpChanged: lastSyncedXpRef.current !== progress.totalXp }
        );
        lastSyncedXpRef.current = progress.totalXp;
        await syncExerciseProgress(userId, progress);
        await syncBadges(userId, progress);
        await syncXpEvents(userId, progress);

        const log = progress.stepLogs[activeDateKey];
        if (log) {
          await syncDailySteps(userId, {
            date: log.date,
            steps: log.steps,
            distanceKm: log.distanceKm,
            source: log.source,
            flagged: log.flagged,
          });
        }
      })();
    }, 1200);

    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
  }, [hydrated, userId, profile, progress, activeDateKey]);

  /* -------------------------------------------------------------- */
  /* Derived values                                                   */
  /* -------------------------------------------------------------- */

  const assigned = useMemo(
    () => getAssignedSession(profile, progress, activeDateKey),
    // `catalogSource` is a dependency because the assignment is derived from
    // the active exercise catalog (server → cache → fallback).
    [profile, progress, activeDateKey, catalogSource]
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
  /* Assigned workout cache (offline)                                 */
  /* -------------------------------------------------------------- */

  // Today's warm-up + main block (and their joint-friendly alternatives)
  // are cached so the session always runs offline.
  useEffect(() => {
    if (!hydrated) return;
    if (assigned.all.length === 0) return;

    const entries = assigned.all;
    const alternatives = entries.flatMap((item) => getCatalogAlternatives(item.exercise));
    void cacheAssignedExercises(entries, alternatives, activeDateKey);
  }, [hydrated, assigned]);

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

  /**
   * Commits a session, splitting the logged work into "completed" (worth XP)
   * and "partial" (saved locally, but worth no XP).
   *
   * The two steps are chained on the same progress snapshot, so the partial
   * work is recorded on top of the XP that was already granted.
   */
  const commitSessionSplit = useCallback(
    (
      completed: { exerciseId: string; log: SetLog }[],
      partial: { exerciseId: string; log: SetLog }[],
      date?: string,
      durationSeconds?: number
    ) => {
      const result = recordSessionSplit(
        progressRef.current,
        completed,
        partial,
        date ?? activeDateKey,
        durationSeconds
      );

      setProgress(result.progress);

      return {
        xpEarned: result.xpEarned,
        masteredExerciseIds: result.masteredExerciseIds,
        unlockedBadgeIds: result.unlockedBadgeIds,
      };
    },
    [activeDateKey]
  );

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
              progress: increaseTarget(progressRef.current, exerciseId),
              masteredExerciseIds: [] as string[],
              unlockedBadgeIds: [] as string[],
              xpEarned: 0,
              nextExercise: undefined,
            }
          : advanceToNextLevel(progressRef.current, exerciseId, profileRef.current, options);

      progressRef.current = result.progress;
      setProgress(result.progress);
      return result;
    },
    []
  );

  const requestNextLevel = useCallback(
    async (exerciseId: string): Promise<NextLevelResult> => loadNextLevel(exerciseId),
    []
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

  const setActiveSession = useCallback((session: ActiveSession | null) => {
    setActiveSessionState(session);
    if (session) {
      void writeActiveSession(session);
    } else {
      void clearActiveSession();
    }
  }, []);

  const startLocalPreview = useCallback((displayName?: string) => {
    setLocalPreview(true);
    setAuthMode('signed-out');
    setProfile((current) => ({
      ...current,
      displayName: displayName?.trim() || current.displayName || 'Local Athlete',
    }));
  }, []);

  /**
   * Signs the athlete out — from Supabase *and* from Local Preview.
   *
   * The flow is deliberately forgiving so the athlete is never stuck:
   *
   * 1. `supabase.auth.signOut()` is attempted but any error is swallowed, so
   *    signing out still works offline (or when Supabase is not configured).
   * 2. The `localPreview` flag is cleared **and persisted**, otherwise the
   *    app would drop the athlete straight back into the preview on the next
   *    launch.
   * 3. Any in-progress session is dropped so the next athlete never inherits
   *    somebody else's half-finished workout.
   * 4. The auth state is reset immediately and the router is sent to /auth.
   */
  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Offline or a broken session — the local sign-out must still happen.
      }
    }

    // Leave Local Preview for good and persist the change right away (the
    // regular persistence effect only runs while the app is hydrated).
    setLocalPreview(false);
    await writeJson(localStore, LOCAL_PREVIEW_KEY, false);

    // Do not leak an unfinished workout into the next session.
    setActiveSessionState(null);
    await clearActiveSession();

    setUserId(null);
    setEmail(null);
    setAuthMode('signed-out');

    try {
      router.replace('/auth');
    } catch {
      // The route gate will redirect anyway if the router is not ready.
    }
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

  /* -------------------------------------------------------------- */
  /* Steps                                                           */
  /* -------------------------------------------------------------- */

  const stepLengthCm = useMemo(
    () =>
      effectiveStepLengthCm({
        heightCm: profile.heightCm,
        sex:
          profile.sex === 'male' || profile.sex === 'female'
            ? profile.sex
            : profile.sex === null
              ? null
              : 'neutral',
        calibratedStepLengthCm: profile.calibratedStepLengthCm,
      }),
    [profile.heightCm, profile.sex, profile.calibratedStepLengthCm]
  );

  const todayLog = progress.stepLogs[activeDateKey];

  const steps = useMemo<StepTrackingState>(() => {
    const logged = todayLog?.steps ?? 0;
    return {
      steps: logged,
      creditedSteps: getCreditedSteps(progress, activeDateKey),
      distanceKm: todayLog?.distanceKm ?? stepsToDistanceKm(logged, stepLengthCm),
      source: todayLog?.source ?? stepSource,
      flagged: todayLog?.flagged ?? false,
      permitted: stepPermitted,
      available: stepAvailable,
      claimed: todayLog?.claimed ?? false,
    };
  }, [progress, activeDateKey, todayLog, stepLengthCm, stepSource, stepPermitted, stepAvailable]);

  const pushStepReading = useCallback(
    (reading: StepReading, source: StepSource) => {
      const { accumulator, reading: lastReading } = accumulateReading(
        accumulatorRef.current,
        lastReadingRef.current,
        reading
      );
      accumulatorRef.current = accumulator;
      lastReadingRef.current = lastReading;

      const distanceKm = stepsToDistanceKm(accumulator.steps, stepLengthCm);
      const dateKey = activeDateKey;

      setProgress((current) =>
        recordStepActivity(current, {
          date: dateKey,
          steps: accumulator.steps,
          distanceKm,
          source,
          flagged: accumulator.flagged,
        })
      );
    },
    [activeDateKey, stepLengthCm]
  );

  const enableStepTracking = useCallback(async () => {
    const provider = stepProviderRef.current;

    const available = await provider.isAvailable();
    setStepAvailable(available);
    if (!available) {
      setStepSource('manual_unavailable');
      setStepPermitted(false);
      return;
    }

    const permitted = await provider.requestPermission();
    setStepPermitted(permitted);
    setStepSource(permitted ? provider.source : 'manual_unavailable');

    if (!permitted) return;

    try {
      const start = new Date(`${activeDateKey}T00:00:00`);
      const baseline = await provider.getStepCountAsync(start);
      if (baseline > 0) {
        accumulatorRef.current = {
          ...accumulatorRef.current,
          steps: baseline,
          creditedSteps: Math.min(baseline, 15000),
        };
        lastReadingRef.current = { steps: baseline, timestamp: Date.now() };
        pushStepReading({ steps: baseline, timestamp: Date.now() }, provider.source);
      }
    } catch {
      // A missing baseline is not fatal — live readings will fill it in.
    }

    await provider.start((reading) => {
      pushStepReading(reading, provider.source);
    });
  }, [activeDateKey, pushStepReading]);

  // Start step tracking as soon as the app is ready. On web, in the
  // simulator, or when permission is denied this degrades gracefully to the
  // `manual_unavailable` provider — no steps, no XP.
  useEffect(() => {
    if (!hydrated) return;
    void enableStepTracking();
  }, [hydrated, enableStepTracking]);

  const claimStepQuest = useCallback(
    (quest: DailyQuest) => {
      const result = claimStepQuestXp(progress, quest, activeDateKey);
      if (result.progress !== progress) {
        setProgress(result.progress);
      }
      return { xpEarned: result.xpEarned, claimed: result.claimed };
    },
    [progress, activeDateKey]
  );

  const setCalibratedStepLength = useCallback((cm: number | null) => {
    setProfile((current) => ({ ...current, calibratedStepLengthCm: cm }));
  }, []);

  const value = useMemo<AppStateValue>(
    () => ({
      hydrated,
      authMode,
      userId,
      email,
      localPreview,
      supabaseAvailable: isSupabaseConfigured,
      catalogSource,
      offlinePreview: isOfflinePreview(),
      startLocalPreview,
      profile,
      progress,
      assigned,
      quests,
      todayKey: activeDateKey,
      activeSession,
      setActiveSession,
      steps,
      enableStepTracking,
      claimStepQuest,
      setCalibratedStepLength,
      updateProfile,
      togglePainTag,
      setActiveGoal,
      toggleSecondaryGoal,
      completeOnboarding,
      commitSessionSplit,
      applyCompletionChoice,
      swapExercise,
      requestNextLevel,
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
      activeSession,
      setActiveSession,
      updateProfile,
      togglePainTag,
      setActiveGoal,
      toggleSecondaryGoal,
      completeOnboarding,
      commitSessionSplit,
      applyCompletionChoice,
      swapExercise,
      requestNextLevel,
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
