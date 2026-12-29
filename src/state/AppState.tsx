import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { ContraindicationTag, Exercise } from '../data/exercises';
import {
  defaultProgress,
  emptyProfile,
  getDailyQuests,
  getDailyWorkout,
  ProgressState,
  recordSession,
  resolveExerciseForProfile,
  todayKey,
  UserProfile,
} from '../lib/progress';
import { localStore, readJson, StorageKeys, writeJson } from '../lib/storage';

interface AppStateValue {
  hydrated: boolean;
  profile: UserProfile;
  progress: ProgressState;
  dailyExercises: Exercise[];
  quests: ReturnType<typeof getDailyQuests>;
  updateProfile: (patch: Partial<UserProfile>) => void;
  togglePainTag: (tag: ContraindicationTag) => void;
  completeSession: (exerciseIds: string[]) => void;
  markMastered: (exerciseId: string) => void;
  resetProgress: () => void;
}

const AppStateContext = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [progress, setProgress] = useState<ProgressState>(defaultProgress);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [storedProfile, storedProgress] = await Promise.all([
        readJson<UserProfile>(localStore, StorageKeys.profile, emptyProfile),
        readJson<ProgressState>(localStore, StorageKeys.progress, defaultProgress),
      ]);
      if (cancelled) return;
      setProfile({ ...emptyProfile, ...storedProfile });
      setProgress({ ...defaultProgress, ...storedProgress });
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void writeJson(localStore, StorageKeys.profile, profile);
  }, [profile, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void writeJson(localStore, StorageKeys.progress, progress);
  }, [progress, hydrated]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setProfile((current) => {
      const next = { ...current, ...patch };
      if (typeof next.age === 'number') {
        next.under18Mode = next.age < 18;
      }
      return next;
    });
  }, []);

  const togglePainTag = useCallback((tag: ContraindicationTag) => {
    setProfile((current) => ({
      ...current,
      activePainTags: current.activePainTags.includes(tag)
        ? current.activePainTags.filter((value) => value !== tag)
        : [...current.activePainTags, tag],
    }));
  }, []);

  const masteredIds = useMemo(
    () =>
      Object.values(progress.exerciseProgress)
        .filter((entry) => entry.mastered)
        .map((entry) => entry.exerciseId),
    [progress.exerciseProgress]
  );

  const dailyExercises = useMemo(() => {
    const base = getDailyWorkout(todayKey(), masteredIds);
    return base.map((exercise) => resolveExerciseForProfile(exercise, profile));
  }, [masteredIds, profile]);

  const quests = useMemo(() => getDailyQuests(todayKey()), []);

  const completeSession = useCallback((exerciseIds: string[]) => {
    setProgress((current) => recordSession(current, exerciseIds, todayKey()));
  }, []);

  const markMastered = useCallback((exerciseId: string) => {
    setProgress((current) => {
      const previous = current.exerciseProgress[exerciseId];
      const exercise = { ...defaultProgress.exerciseProgress[exerciseId] };
      void exercise;
      return {
        ...current,
        exerciseProgress: {
          ...current.exerciseProgress,
          [exerciseId]: {
            exerciseId,
            masteryXp: previous?.masteryXp ?? 999,
            timesCompleted: (previous?.timesCompleted ?? 0) + 1,
            mastered: true,
          },
        },
      };
    });
  }, []);

  const resetProgress = useCallback(() => {
    setProgress(defaultProgress);
  }, []);

  const value = useMemo<AppStateValue>(
    () => ({
      hydrated,
      profile,
      progress,
      dailyExercises,
      quests,
      updateProfile,
      togglePainTag,
      completeSession,
      markMastered,
      resetProgress,
    }),
    [
      hydrated,
      profile,
      progress,
      dailyExercises,
      quests,
      updateProfile,
      togglePainTag,
      completeSession,
      markMastered,
      resetProgress,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateValue {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return value;
}
