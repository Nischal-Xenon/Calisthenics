import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Award,
  ChevronRight,
  Flame,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer as TimerIcon,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';

import { ExerciseBadge } from '../src/components/ExerciseBadge';
import { ExerciseMannequin } from '../src/components/ExerciseMannequin';
import { PhaseProgressBar } from '../src/components/PhaseProgressBar';
import { BigTimer, useCountdown, useStopwatch } from '../src/components/SessionTimer';
import { Card, EmptyState, PrimaryButton, SectionTitle } from '../src/components/ui';
import { COOLDOWN_ROUTINES, formatDuration } from '../src/data/cooldown';
import { Exercise, getExerciseById } from '../src/data/exercises';
import { getBadgeDefinition } from '../src/lib/badges';
import { readCuesEnabled, useTimerCues, writeCuesEnabled } from '../src/lib/cues';
import { levelToRank } from '../src/lib/ranks';
import {
  ActiveSession,
  LoggedSet,
  buildSessionPlan,
  computeTotals,
  createActiveSession,
  readActiveSession,
  splitCommitEntries,
} from '../src/lib/session';
import { useAppState } from '../src/state/AppState';
import { colors, radius, spacing } from '../src/theme';

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

type Stage = 'set' | 'rest';

/** Fallback hold length when a plan entry has no explicit hold target. */
const HOLD_DEFAULT_SECONDS = 45;
/** Fallback rest length between sets. */
const REST_DEFAULT_SECONDS = 60;
/** Fallback warm-up timer length for timed warm-ups. */
const WARMUP_DEFAULT_SECONDS = 30;

/** Whole seconds since the session started, for the history feed. */
function sessionDurationSeconds(startedAt: string): number {
  const start = new Date(startedAt).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.round((Date.now() - start) / 1000));
}

interface CommitResult {
  xpEarned: number;
  masteredExerciseIds: string[];
  unlockedBadgeIds: string[];
}

export default function SessionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Never let the screen lock mid-hold or mid-rest.
  useKeepAwake();
  const {
    hydrated,
    profile,
    progress,
    todayKey,
    activeSession,
    setActiveSession,
    commitSessionSplit,
    applyCompletionChoice,
    requestNextLevel,
    toggleShowcase,
  } = useAppState();

  const [booted, setBooted] = useState(false);
  const [repsDraft, setRepsDraft] = useState('');
  const [repsModalOpen, setRepsModalOpen] = useState(false);
  const [mistakeModalOpen, setMistakeModalOpen] = useState(false);
  const [activeMistakeId, setActiveMistakeId] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('set');
  const [running, setRunning] = useState(false);
  const [restDone, setRestDone] = useState(false);
  const [nextIsNewExercise, setNextIsNewExercise] = useState(false);
  const [summary, setSummary] = useState<CommitResult | null>(null);
  /** Sound / haptic countdown cues (persisted locally). */
  const [cuesEnabled, setCuesEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    void readCuesEnabled().then((enabled) => {
      if (active) setCuesEnabled(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleCues = useCallback(() => {
    setCuesEnabled((previous) => {
      const next = !previous;
      void writeCuesEnabled(next);
      return next;
    });
  }, []);
  /** The exercise whose next level is currently being loaded from the server. */
  const [advancePending, setAdvancePending] = useState<string | null>(null);
  /** The offline notice shown when the next level cannot be loaded. */
  const [advanceNotice, setAdvanceNotice] = useState<{
    message: string;
    detail?: string;
    exerciseId: string;
  } | null>(null);

  const sessionRef = useRef<ActiveSession | null>(null);
  sessionRef.current = activeSession;

  /* ---------------------------------------------------------------- */
  /* Boot: restore an interrupted session, or start a fresh one        */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    void (async () => {
      const stored = await readActiveSession();
      if (cancelled) return;

      if (stored && stored.date === todayKey && !stored.finished) {
        sessionRef.current = stored;
        setActiveSession(stored);
      } else {
        const plan = buildSessionPlan(profile, progress, todayKey);
        const created = createActiveSession(plan);
        sessionRef.current = created;
        setActiveSession(created);
      }
      setBooted(true);
    })();

    return () => {
      cancelled = true;
    };
    // Boot runs once, when the app state has hydrated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const session = activeSession;
  const plan = session?.plan ?? null;

  const warmupEntry = plan?.warmup[session?.warmupIndex ?? 0] ?? null;
  const mainEntry = plan?.main[session?.exerciseIndex ?? 0] ?? null;
  const cooldownRoutine = COOLDOWN_ROUTINES[session?.cooldownIndex ?? 0] ?? null;

  const mainExercise: Exercise | null = mainEntry
    ? (getExerciseById(mainEntry.exerciseId) ?? null)
    : null;
  const warmupExercise: Exercise | null = warmupEntry
    ? (getExerciseById(warmupEntry.exerciseId) ?? null)
    : null;

  const setNumber = (session?.setIndex ?? 0) + 1;
  const totalSets = mainEntry?.targetSets ?? 0;

  /* ---------------------------------------------------------------- */
  /* Session mutations                                                 */
  /* ---------------------------------------------------------------- */

  const persist = useCallback(
    (next: ActiveSession) => {
      sessionRef.current = next;
      setActiveSession(next);
    },
    [setActiveSession]
  );

  const finishWarmup = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const nextIndex = current.warmupIndex + 1;
    persist({
      ...current,
      warmupIndex: nextIndex,
      phase: nextIndex >= current.plan.warmup.length ? 'main' : 'warmup',
      updatedAt: new Date().toISOString(),
    });
  }, [persist]);

  const logWarmupReps = useCallback(
    (reps: number) => {
      const current = sessionRef.current;
      if (!current) return;
      const entry = current.plan.warmup[current.warmupIndex];
      if (!entry) return;
      const loggedSets: LoggedSet[] = [
        ...current.loggedSets,
        {
          exerciseId: entry.exerciseId,
          kind: 'warmup',
          setNumber: 1,
          reps,
          holdSeconds: null,
          elapsedSeconds: 0,
          loggedAt: new Date().toISOString(),
        },
      ];
      const nextIndex = current.warmupIndex + 1;
      persist({
        ...current,
        loggedSets,
        warmupIndex: nextIndex,
        phase: nextIndex >= current.plan.warmup.length ? 'main' : 'warmup',
        updatedAt: new Date().toISOString(),
      });
    },
    [persist]
  );

  /**
   * True while the cool-down is running itself — the timer then advances to
   * the next routine on its own.
   */
  const cooldownAutoRef = useRef(false);

  const advanceCooldown = useCallback(
    (auto: boolean) => {
      const current = sessionRef.current;
      if (!current) return;
      cooldownAutoRef.current = auto;
      const nextIndex = current.cooldownIndex + 1;
      if (nextIndex >= COOLDOWN_ROUTINES.length) {
        persist({ ...current, phase: 'summary', updatedAt: new Date().toISOString() });
        return;
      }
      persist({
        ...current,
        cooldownIndex: nextIndex,
        updatedAt: new Date().toISOString(),
      });
    },
    [persist]
  );

  /* ---------------------------------------------------------------- */
  /* Timers                                                            */
  /* ---------------------------------------------------------------- */

  const holdSeconds = mainEntry?.targetHoldSeconds ?? HOLD_DEFAULT_SECONDS;

  const stopwatch = useStopwatch();

  /**
   * The rest clock. The duration is set explicitly from the exercise that was
   * just performed, so the timer always matches the last completed set.
   */
  const rest = useCountdown(REST_DEFAULT_SECONDS, () => setRestDone(true));

  /**
   * `logSet` is referenced by the hold countdown's completion callback, which
   * is created before `logSet` itself — the ref breaks that cycle.
   */
  const logSetRef = useRef<(set: LoggedSet) => void>(() => undefined);

  /**
   * Saves one completed main set and moves the session into the rest stage.
   *
   * The exercise/set indices advance immediately so the persisted session
   * always points at the *next* set to perform — that is what makes an
   * interrupted session resumable.
   */
  const logSet = useCallback(
    (set: LoggedSet) => {
      const current = sessionRef.current;
      if (!current) return;

      const entry = current.plan.main[current.exerciseIndex];
      const loggedSets = [...current.loggedSets, set];
      const isLastSetOfExercise = current.setIndex + 1 >= (entry?.targetSets ?? 1);
      const isLastExercise = current.exerciseIndex + 1 >= current.plan.main.length;

      const next: ActiveSession = {
        ...current,
        loggedSets,
        setIndex: isLastSetOfExercise ? 0 : current.setIndex + 1,
        exerciseIndex: isLastSetOfExercise
          ? Math.min(
              current.exerciseIndex + 1,
              Math.max(0, current.plan.main.length - 1)
            )
          : current.exerciseIndex,
        phase: isLastSetOfExercise && isLastExercise ? 'cooldown' : 'main',
        updatedAt: new Date().toISOString(),
      };

      persist(next);
      stopwatch.reset();
      setRunning(false);
      setRestDone(false);

      if (isLastSetOfExercise && isLastExercise) {
        // The last main set is done — the cool-down starts automatically.
        setStage('set');
        return;
      }

      setStage('rest');
      setNextIsNewExercise(isLastSetOfExercise);
      rest.setDuration(entry?.restSeconds ?? REST_DEFAULT_SECONDS);
      rest.start();
    },
    [persist, rest, stopwatch]
  );

  logSetRef.current = logSet;

  const handleHoldComplete = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const entry = current.plan.main[current.exerciseIndex];
    if (!entry) return;
    const seconds = entry.targetHoldSeconds ?? HOLD_DEFAULT_SECONDS;
    logSetRef.current({
      exerciseId: entry.exerciseId,
      kind: 'main',
      setNumber: current.setIndex + 1,
      reps: null,
      holdSeconds: seconds,
      elapsedSeconds: seconds,
      loggedAt: new Date().toISOString(),
    });
  }, []);

  const hold = useCountdown(HOLD_DEFAULT_SECONDS, handleHoldComplete);
  const warmup = useCountdown(WARMUP_DEFAULT_SECONDS, () => {
    finishWarmup();
  });

  const cooldown = useCountdown(30, () => {
    advanceCooldown(true);
  });

  // Cue the final 3-2-1 and the completion of each countdown (haptics + a soft
  // chime where available). The toggle in the header controls all of them.
  useTimerCues(hold.remaining, hold.running, cuesEnabled);
  useTimerCues(rest.remaining, rest.running, cuesEnabled);
  useTimerCues(cooldown.remaining, cooldown.running, cuesEnabled);

  /* ---------------------------------------------------------------- */
  /* Timer durations follow the current plan entry                    */
  /* ---------------------------------------------------------------- */

  // The applied duration is tracked by identity so a re-render never resets a
  // clock that is already running, while a genuinely new item always gets a
  // fresh duration — even when two items happen to last the same number of
  // seconds.
  const holdItemRef = useRef<string | null>(null);
  const warmupItemRef = useRef<string | null>(null);
  const cooldownItemRef = useRef<string | null>(null);

  useEffect(() => {
    if (!mainEntry) return;
    if (holdItemRef.current === mainEntry.exerciseId) return;
    holdItemRef.current = mainEntry.exerciseId;
    hold.setDuration(mainEntry.targetHoldSeconds ?? HOLD_DEFAULT_SECONDS);
  }, [hold, mainEntry]);

  useEffect(() => {
    if (!warmupEntry) return;
    if (warmupItemRef.current === warmupEntry.exerciseId) return;
    warmupItemRef.current = warmupEntry.exerciseId;
    warmup.setDuration(warmupEntry.targetHoldSeconds ?? WARMUP_DEFAULT_SECONDS);
  }, [warmup, warmupEntry]);

  useEffect(() => {
    if (!cooldownRoutine) return;
    if (cooldownItemRef.current === cooldownRoutine.id) return;
    cooldownItemRef.current = cooldownRoutine.id;
    cooldown.setDuration(cooldownRoutine.seconds);
    // A routine that finished on its own rolls straight into the next one.
    if (cooldownAutoRef.current) cooldown.start();
  }, [cooldown, cooldownRoutine]);

  /**
   * Starts the next set once the rest timer has elapsed.
   *
   * The indices were already advanced by `logSet`, so this only kicks off the
   * timer for whatever set comes next.
   */
  const startNextSet = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;

    const nextEntry = current.plan.main[current.exerciseIndex];
    if (!nextEntry) return;

    rest.pause();
    setRestDone(false);
    setStage('set');
    setRunning(true);

    if (nextEntry.mode === 'hold') {
      hold.setDuration(nextEntry.targetHoldSeconds ?? HOLD_DEFAULT_SECONDS);
      hold.start();
    } else {
      stopwatch.reset();
      stopwatch.start();
    }
  }, [hold, rest, stopwatch]);

  /* ---------------------------------------------------------------- */
  /* XP commit — once, when the summary is reached                     */
  /* ---------------------------------------------------------------- */

  const commitGuardRef = useRef(false);

  /**
   * The single place where a session's XP is committed.
   *
   * The guard makes the commit idempotent: the XP event ids are deterministic
   * (`session:<date>:<exerciseId>` and `mastery:<exerciseId>`), so a retry
   * can never double-count.
   */
  useEffect(() => {
    const current = sessionRef.current;
    if (!current || current.phase !== 'summary') return;

    // Already committed (e.g. the summary was restored after a reload) —
    // show what was granted without committing again.
    if (current.committed) {
      setSummary((previous) =>
        previous ?? {
          xpEarned: current.xpAwarded,
          masteredExerciseIds: current.masteredExerciseIds,
          unlockedBadgeIds: current.unlockedBadgeIds,
        }
      );
      return;
    }

    if (commitGuardRef.current) return;
    commitGuardRef.current = true;

    const split = splitCommitEntries(current.loggedSets, current.plan);
    const result = commitSessionSplit(
      split.completed,
      split.partial,
      current.date,
      sessionDurationSeconds(current.startedAt)
    );

    persist({
      ...current,
      committed: true,
      finished: true,
      xpAwarded: result.xpEarned,
      masteredExerciseIds: result.masteredExerciseIds,
      unlockedBadgeIds: result.unlockedBadgeIds,
      updatedAt: new Date().toISOString(),
    });
    setSummary(result);
  }, [session?.phase, session?.committed, commitSessionSplit, persist]);

  /* ---------------------------------------------------------------- */
  /* Totals                                                            */
  /* ---------------------------------------------------------------- */

  // Keeps the elapsed-time readout in the header and summary live.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const totals = useMemo(() => {
    if (!session) {
      return {
        durationSeconds: 0,
        setsCompleted: 0,
        totalReps: 0,
        totalHoldSeconds: 0,
        exercisesTrained: 0,
      };
    }
    return computeTotals(
      session.loggedSets,
      session.startedAt,
      new Date().toISOString()
    );
    // `tick` re-computes the elapsed time every second.
  }, [session, tick]);

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */

  const startSet = useCallback(() => {
    setStage('set');
    setRunning(true);
    stopwatch.reset();
    stopwatch.start();
  }, [stopwatch]);

  const startHold = useCallback(() => {
    setStage('set');
    setRunning(true);
    stopwatch.reset();
    hold.setDuration(holdSeconds);
    hold.start();
  }, [hold, holdSeconds, stopwatch]);

  const stopHoldEarly = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const entry = current.plan.main[current.exerciseIndex];
    if (!entry) return;
    const target = entry.targetHoldSeconds ?? HOLD_DEFAULT_SECONDS;
    // Pause first so the remaining time is frozen at its exact value, then
    // work out how long the hold actually lasted.
    hold.pause();
    const actuallyHeld = Math.max(0, target - hold.readRemaining());
    setRunning(false);
    logSet({
      exerciseId: entry.exerciseId,
      kind: 'main',
      setNumber: current.setIndex + 1,
      reps: null,
      holdSeconds: actuallyHeld,
      elapsedSeconds: actuallyHeld,
      loggedAt: new Date().toISOString(),
    });
  }, [hold, logSet]);

  const finishRepSet = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const entry = current.plan.main[current.exerciseIndex];
    if (!entry) return;
    setRepsDraft(String(entry.targetReps ?? 10));
    setRepsModalOpen(true);
  }, []);

  const confirmReps = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const entry = current.plan.main[current.exerciseIndex];
    if (!entry) return;
    const reps = Math.max(0, Number.parseInt(repsDraft, 10) || 0);
    setRepsModalOpen(false);
    setRunning(false);
    logSet({
      exerciseId: entry.exerciseId,
      kind: 'main',
      setNumber: current.setIndex + 1,
      reps,
      holdSeconds: null,
      elapsedSeconds: stopwatch.elapsed,
      loggedAt: new Date().toISOString(),
    });
  }, [logSet, repsDraft, stopwatch.elapsed]);

  const skipRest = useCallback(() => {
    rest.pause();
    setRestDone(true);
  }, [rest]);

  const endSessionEarly = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;

    const close = () => {
      setActiveSession(null);
      router.replace('/(tabs)');
    };

    // The summary already committed the XP — never commit twice.
    if (current.committed) {
      close();
      return;
    }

    Alert.alert(
      'End session early?',
      'Your logged sets are saved. Mastery XP is only granted for work you actually completed.',
      [
        { text: 'Keep training', style: 'cancel' },
        {
          text: 'End session',
          style: 'destructive',
          onPress: () => {
            // The real logged sets are saved locally, but XP is only granted
            // for exercises whose required sets were actually performed.
            const split = splitCommitEntries(current.loggedSets, current.plan);
            commitSessionSplit(
              split.completed,
              split.partial,
              current.date,
              sessionDurationSeconds(current.startedAt)
            );
            close();
          },
        },
      ]
    );
  }, [commitSessionSplit, router, setActiveSession]);

  /**
   * "Move to Next Level" is online-gated: the next node has to be assigned by
   * the server. When the server cannot be reached nothing is unlocked — the
   * athlete sees the offline notice with a Retry button instead.
   */
  const requestAdvance = useCallback(
    async (exerciseId: string) => {
      setAdvancePending(exerciseId);
      const result = await requestNextLevel(exerciseId);
      setAdvancePending(null);

      if (result.status !== 'ok') {
        setAdvanceNotice({
          message: result.message,
          detail: result.detail,
          exerciseId,
        });
        return;
      }

      applyCompletionChoice(exerciseId, 'advance');
    },
    [applyCompletionChoice, requestNextLevel]
  );

  const finishSession = useCallback(() => {
    setActiveSession(null);
    router.replace('/(tabs)');
  }, [router, setActiveSession]);

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  if (!hydrated || !booted || !session || !plan) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.centered}>
          <Text style={styles.loadingText}>Preparing your session…</Text>
        </View>
      </View>
    );
  }

  const phase = session.phase;
  const warmupProgress =
    plan.warmup.length === 0 ? 1 : session.warmupIndex / plan.warmup.length;
  const mainProgress =
    plan.main.length === 0 ? 1 : (session.exerciseIndex + 1) / plan.main.length;
  const cooldownProgress =
    COOLDOWN_ROUTINES.length === 0
      ? 1
      : session.cooldownIndex / COOLDOWN_ROUTINES.length;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.headerBlock}>
        <View style={styles.header}>
          <Pressable
            onPress={endSessionEarly}
            hitSlop={12}
            accessibilityLabel="End session early"
          >
            <X size={22} color={colors.textMuted} />
          </Pressable>
          <Text style={styles.headerTitle}>Guided Session</Text>
          <View style={styles.headerRight}>
            <View style={styles.headerTimer}>
              <TimerIcon size={14} color={colors.textFaint} />
              <Text style={styles.headerTimerText}>
                {Math.floor(totals.durationSeconds / 60)}m
              </Text>
            </View>
            <Pressable
              onPress={toggleCues}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={cuesEnabled ? 'Mute timer cues' : 'Enable timer cues'}
              style={styles.cueButton}
            >
              {cuesEnabled ? (
                <Volume2 size={18} color={colors.accent} />
              ) : (
                <VolumeX size={18} color={colors.textFaint} />
              )}
            </Pressable>
          </View>
        </View>

        <View style={styles.phaseBar}>
          <PhaseProgressBar
            phase={phase}
            warmupProgress={warmupProgress}
            mainProgress={mainProgress}
            cooldownProgress={cooldownProgress}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {phase === 'warmup' ? (
          <WarmupPhase
            key={`warmup-${session.warmupIndex}`}
            exercise={warmupExercise}
            entry={warmupEntry}
            current={session.warmupIndex + 1}
            total={plan.warmup.length}
            countdown={warmup}
            onStart={() => {
              if (!warmupEntry) return;
              warmup.setDuration(warmupEntry.targetHoldSeconds ?? WARMUP_DEFAULT_SECONDS);
              warmup.start();
            }}
            onPause={warmup.pause}
            onSkip={finishWarmup}
            onLogReps={logWarmupReps}
            onOpenMistakes={() => setMistakeModalOpen(true)}
            activeMistakeId={activeMistakeId}
          />
        ) : null}

        {phase === 'main' ? (
          <MainPhase
            exercise={mainExercise}
            entry={mainEntry}
            setNumber={setNumber}
            totalSets={totalSets}
            stage={stage}
            running={running}
            restDone={restDone}
            nextIsNewExercise={nextIsNewExercise}
            rest={rest}
            hold={hold}
            stopwatch={stopwatch}
            onStartSet={startSet}
            onStartHold={startHold}
            onPauseHold={hold.pause}
            onResumeHold={hold.start}
            onStopHoldEarly={stopHoldEarly}
            onFinishRepSet={finishRepSet}
            onSkipRest={skipRest}
            onResetRestDone={() => setRestDone(false)}
            onStartNext={startNextSet}
            onOpenMistakes={() => setMistakeModalOpen(true)}
            activeMistakeId={activeMistakeId}
          />
        ) : null}

        {phase === 'cooldown' ? (
          <CooldownPhase
            routine={cooldownRoutine}
            index={session.cooldownIndex}
            countdown={cooldown}
            onStart={cooldown.start}
            onPause={cooldown.pause}
            onSkip={() => advanceCooldown(false)}
          />
        ) : null}

        {phase === 'summary' ? (
          <SummaryPhase
            session={session}
            totals={totals}
            summary={summary}
            onIncrease={(exerciseId) => {
              applyCompletionChoice(exerciseId, 'increase');
            }}
            onAdvance={(exerciseId) => {
              void requestAdvance(exerciseId);
            }}
            advancePending={advancePending}
            onPin={toggleShowcase}
            onDone={finishSession}
          />
        ) : null}
      </ScrollView>

      {/* Reps input modal */}
      <Modal
        visible={repsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRepsModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setRepsModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <Text style={styles.modalTitle}>Reps completed</Text>
            <Text style={styles.modalSubtitle}>
              Enter the exact total reps you finished for set {setNumber}.
            </Text>

            <View style={styles.stepperRow}>
              <Pressable
                style={styles.stepperButton}
                onPress={() =>
                  setRepsDraft((value) =>
                    String(Math.max(0, (Number.parseInt(value, 10) || 0) - 1))
                  )
                }
              >
                <Minus size={20} color={colors.text} />
              </Pressable>
              <TextInput
                style={styles.stepperInput}
                value={repsDraft}
                onChangeText={(value) => setRepsDraft(value.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                accessibilityLabel="Reps completed"
              />
              <Pressable
                style={styles.stepperButton}
                onPress={() =>
                  setRepsDraft((value) =>
                    String((Number.parseInt(value, 10) || 0) + 1)
                  )
                }
              >
                <Plus size={20} color={colors.text} />
              </Pressable>
            </View>

            <PrimaryButton
              label={`Log Set ${setNumber} & Start Rest`}
              onPress={confirmReps}
              icon={<Text style={styles.checkGlyph}>✓</Text>}
            />
            <Pressable
              style={styles.cancelButton}
              onPress={() => setRepsModalOpen(false)}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Offline notice — the next level could not be loaded from the server */}
      <Modal
        visible={advanceNotice !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAdvanceNotice(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setAdvanceNotice(null)}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <View style={styles.noticeIconRow}>
              <AlertTriangle size={18} color={colors.warn} />
              <Text style={styles.modalTitle}>Next level unavailable</Text>
            </View>
            <Text style={styles.modalSubtitle}>{advanceNotice?.message}</Text>
            {advanceNotice?.detail ? (
              <Text style={styles.noticeDetail}>{advanceNotice.detail}</Text>
            ) : null}
            <View style={styles.noticeActions}>
              <Pressable
                style={styles.noticeSecondary}
                onPress={() => setAdvanceNotice(null)}
              >
                <Text style={styles.cancelText}>Not now</Text>
              </Pressable>
              <Pressable
                style={styles.noticePrimary}
                onPress={() => {
                  const exerciseId = advanceNotice?.exerciseId;
                  setAdvanceNotice(null);
                  if (exerciseId) void requestAdvance(exerciseId);
                }}
              >
                <Text style={styles.noticePrimaryText}>Retry</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Form & mistakes modal */}
      <MistakeModal
        visible={mistakeModalOpen}
        exercise={mainExercise ?? warmupExercise}
        activeMistakeId={activeMistakeId}
        onSelect={(mistakeId) => {
          setActiveMistakeId(mistakeId);
          setMistakeModalOpen(false);
        }}
        onClose={() => setMistakeModalOpen(false)}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Phases                                                              */
/* ------------------------------------------------------------------ */

function WarmupPhase({
  exercise,
  entry,
  current,
  total,
  countdown,
  onStart,
  onPause,
  onSkip,
  onLogReps,
  onOpenMistakes,
  activeMistakeId,
}: {
  exercise: Exercise | null;
  entry: {
    exerciseId: string;
    targetReps: number | null;
    targetHoldSeconds: number | null;
  } | null;
  current: number;
  total: number;
  countdown: ReturnType<typeof useCountdown>;
  onStart: () => void;
  onPause: () => void;
  onSkip: () => void;
  onLogReps: (reps: number) => void;
  onOpenMistakes: () => void;
  activeMistakeId: string | null;
}) {
  const [reps, setReps] = useState(() => String(entry?.targetReps ?? 0));

  if (!exercise || !entry) {
    return (
      <EmptyState
        title="Warm-up complete"
        message="Move on to your main sets."
      />
    );
  }

  const cue =
    exercise.form_guide.execution_cues[0] ?? exercise.form_guide.breathing;
  const rank = levelToRank(exercise.level);
  const timed =
    entry.targetHoldSeconds !== null && entry.targetHoldSeconds !== undefined;

  return (
    <View style={styles.phaseWrap}>
      <View style={styles.phaseHeaderRow}>
        <Text style={styles.phaseEyebrow}>
          WARM-UP {current} OF {total}
        </Text>
        <View style={[styles.rankPill, { borderColor: rank.color }]}>
          <Text style={[styles.rankPillText, { color: rank.color }]}>
            {rank.label}
          </Text>
        </View>
      </View>

      <Text style={styles.phaseTitle} numberOfLines={2}>{exercise.name}</Text>

      <Card style={styles.mannequinCard}>
        <ExerciseMannequin
          animation={exercise.animation}
          exerciseId={exercise.exercise_id}
          activeMistakeId={activeMistakeId}
          width={240}
          height={250}
        />
      </Card>

      <View style={styles.cueBox}>
        <Text style={styles.cueLabel}>COACHING CUE</Text>
        <Text style={styles.cueText}>{cue}</Text>
      </View>

      {timed ? (
        <>
          <BigTimer
            seconds={countdown.remaining}
            duration={countdown.duration}
            variant="hold"
            label="HOLD TIMER"
            tint={countdown.running ? colors.accent : colors.textMuted}
            pulsing={countdown.running}
          />
          <PrimaryButton
            label={countdown.running ? 'Pause' : 'Start Timer'}
            tone={countdown.running ? 'ghost' : 'accent'}
            onPress={countdown.running ? onPause : onStart}
            icon={
              countdown.running ? (
                <Pause size={16} color={colors.text} />
              ) : (
                <Play size={16} color="#052E16" />
              )
            }
          />
        </>
      ) : (
        <View style={styles.repsRow}>
          <Text style={styles.repsLabel}>Target {entry.targetReps ?? 0} reps</Text>
          <View style={styles.stepperRow}>
            <Pressable
              style={styles.stepperButton}
              onPress={() =>
                setReps((value) =>
                  String(Math.max(0, (Number.parseInt(value, 10) || 0) - 1))
                )
              }
            >
              <Minus size={18} color={colors.text} />
            </Pressable>
            <TextInput
              style={styles.stepperInput}
              value={reps}
              onChangeText={(value) => setReps(value.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder={String(entry.targetReps ?? 0)}
              placeholderTextColor={colors.textFaint}
              accessibilityLabel="Warm-up reps"
            />
            <Pressable
              style={styles.stepperButton}
              onPress={() =>
                setReps((value) => String((Number.parseInt(value, 10) || 0) + 1))
              }
            >
              <Plus size={18} color={colors.text} />
            </Pressable>
          </View>
        </View>
      )}

      <PrimaryButton
        label={timed ? 'Skip Warm-Up' : 'Next Warm-Up'}
        tone="ghost"
        onPress={() => {
          // Rep-based warm-ups log their reps (which advances the warm-up
          // index); timed warm-ups are simply skipped forward.
          if (timed) onSkip();
          else onLogReps(Math.max(0, Number.parseInt(reps, 10) || 0));
        }}
        icon={<ChevronRight size={16} color={colors.text} />}
      />

      <Pressable style={styles.linkButton} onPress={onOpenMistakes}>
        <AlertTriangle size={14} color={colors.warn} />
        <Text style={styles.linkText}>Form & Mistakes</Text>
      </Pressable>
    </View>
  );
}

function MainPhase({
  exercise,
  entry,
  setNumber,
  totalSets,
  stage,
  running,
  restDone,
  nextIsNewExercise,
  rest,
  hold,
  stopwatch,
  onStartSet,
  onStartHold,
  onPauseHold,
  onResumeHold,
  onStopHoldEarly,
  onFinishRepSet,
  onSkipRest,
  onResetRestDone,
  onStartNext,
  onOpenMistakes,
  activeMistakeId,
}: {
  exercise: Exercise | null;
  entry: {
    exerciseId: string;
    targetSets: number;
    targetReps: number | null;
    targetHoldSeconds: number | null;
    restSeconds: number;
    mode: 'reps' | 'hold';
  } | null;
  setNumber: number;
  totalSets: number;
  stage: Stage;
  running: boolean;
  restDone: boolean;
  /** True when the upcoming set is the first set of the next exercise. */
  nextIsNewExercise: boolean;
  rest: ReturnType<typeof useCountdown>;
  hold: ReturnType<typeof useCountdown>;
  stopwatch: ReturnType<typeof useStopwatch>;
  onStartSet: () => void;
  onStartHold: () => void;
  onPauseHold: () => void;
  onResumeHold: () => void;
  onStopHoldEarly: () => void;
  onFinishRepSet: () => void;
  onSkipRest: () => void;
  onResetRestDone: () => void;
  onStartNext: () => void;
  onOpenMistakes: () => void;
  activeMistakeId: string | null;
}) {
  if (!exercise || !entry) {
    return (
      <EmptyState
        title="No exercises assigned"
        message="Change your aim on the Today tab to unlock new work."
      />
    );
  }

  const rank = levelToRank(exercise.level);
  const cue =
    exercise.form_guide.execution_cues[0] ?? exercise.form_guide.breathing;
  const isHold = entry.mode === 'hold';

  return (
    <View style={styles.phaseWrap}>
      <View style={styles.phaseHeaderRow}>
        <Text style={styles.phaseEyebrow}>
          {stage === 'rest'
            ? `RESTING · NEXT: SET ${setNumber} OF ${totalSets}`
            : `SET ${setNumber} OF ${totalSets}`}
        </Text>
        <View style={[styles.rankPill, { borderColor: rank.color }]}>
          <Text style={[styles.rankPillText, { color: rank.color }]}>
            {rank.label} · {rank.title}
          </Text>
        </View>
      </View>

      <Text style={styles.phaseTitle} numberOfLines={2}>{exercise.name}</Text>

      <Card style={styles.mannequinCard}>
        <ExerciseMannequin
          animation={exercise.animation}
          exerciseId={exercise.exercise_id}
          activeMistakeId={activeMistakeId}
          width={250}
          height={260}
        />
      </Card>

      <View style={styles.cueBox}>
        <Text style={styles.cueLabel}>COACHING CUE</Text>
        <Text style={styles.cueText}>{cue}</Text>
      </View>

      {stage === 'rest' ? (
        <>
          <BigTimer
            seconds={rest.remaining}
            duration={rest.duration}
            variant="rest"
            label="REST"
            tint={restDone ? colors.info : colors.warn}
            pulsing={!restDone}
          />
          <View style={styles.buttonRow}>
            <Pressable style={styles.smallButton} onPress={() => rest.adjust(-15)}>
              <Text style={styles.smallButtonText}>−15s</Text>
            </Pressable>
            <Pressable style={styles.smallButton} onPress={() => rest.adjust(15)}>
              <Text style={styles.smallButtonText}>+15s</Text>
            </Pressable>
            <Pressable style={styles.smallButton} onPress={onSkipRest}>
              <SkipForward size={14} color={colors.text} />
              <Text style={styles.smallButtonText}>Skip</Text>
            </Pressable>
          </View>

          {restDone ? (
            <PrimaryButton
              label={
                nextIsNewExercise ? 'Start Next Exercise' : `Start Set ${setNumber}`
              }
              onPress={onStartNext}
              icon={<Play size={16} color="#052E16" />}
            />
          ) : (
            <View style={styles.waitNote}>
              <Text style={styles.waitText}>
                Resting — the next set button lights up when the timer ends.
              </Text>
            </View>
          )}
        </>
      ) : isHold ? (
        <>
          <BigTimer
            seconds={hold.remaining}
            duration={hold.duration}
            variant="hold"
            label="HOLD"
            tint={running ? colors.accent : colors.textMuted}
            pulsing={running}
          />
          {!running ? (
            <PrimaryButton
              label={`Start Hold (Set ${setNumber})`}
              onPress={onStartHold}
              icon={<Play size={16} color="#052E16" />}
            />
          ) : (
            <View style={styles.buttonRow}>
              <PrimaryButton
                label={hold.running ? 'Pause' : 'Resume'}
                tone="ghost"
                onPress={hold.running ? onPauseHold : onResumeHold}
                icon={
                  hold.running ? (
                    <Pause size={16} color={colors.text} />
                  ) : (
                    <Play size={16} color={colors.text} />
                  )
                }
              />
              <PrimaryButton
                label="Stop Early"
                tone="danger"
                onPress={onStopHoldEarly}
                icon={<RotateCcw size={15} color={colors.danger} />}
              />
            </View>
          )}
        </>
      ) : (
        <>
          {running ? (
            <BigTimer
              seconds={stopwatch.elapsed}
              label="SET ELAPSED"
              tint={colors.info}
              pulsing
            />
          ) : (
            <View style={styles.targetBox}>
              <Text style={styles.targetLabel}>TARGET</Text>
              <Text style={styles.targetValue}>{entry.targetReps ?? 0} reps</Text>
            </View>
          )}

          {!running ? (
            <PrimaryButton
              label={`Start Set ${setNumber}`}
              onPress={onStartSet}
              icon={<Play size={16} color="#052E16" />}
            />
          ) : (
            <PrimaryButton
              label={`Finish Set ${setNumber}`}
              onPress={onFinishRepSet}
              icon={<Trophy size={16} color="#052E16" />}
            />
          )}
        </>
      )}

      <Pressable style={styles.linkButton} onPress={onOpenMistakes}>
        <AlertTriangle size={14} color={colors.warn} />
        <Text style={styles.linkText}>Form & Mistakes</Text>
      </Pressable>
    </View>
  );
}

function CooldownPhase({
  routine,
  index,
  countdown,
  onStart,
  onPause,
  onSkip,
}: {
  routine: (typeof COOLDOWN_ROUTINES)[number] | null;
  index: number;
  countdown: ReturnType<typeof useCountdown>;
  onStart: () => void;
  onPause: () => void;
  onSkip: () => void;
}) {
  if (!routine) {
    return (
      <EmptyState
        title="Cool-down complete"
        message="Nice work — the summary is next."
      />
    );
  }

  return (
    <View style={styles.phaseWrap}>
      <Text style={styles.phaseEyebrow}>
        COOL-DOWN {index + 1} OF {COOLDOWN_ROUTINES.length}
      </Text>
      <Text style={styles.phaseTitle}>{routine.title}</Text>

      <BigTimer
        seconds={countdown.remaining}
        duration={countdown.duration}
        variant="cooldown"
        label="RELEASE"
        tint={countdown.running ? colors.info : colors.textMuted}
        pulsing={countdown.running}
      />

      <View style={styles.cueBox}>
        <Text style={styles.cueLabel}>BREATHE</Text>
        <Text style={styles.cueText}>{routine.breathing}</Text>
        <Text style={styles.cueText}>{routine.cue}</Text>
      </View>

      <View style={styles.buttonRow}>
        {countdown.running ? (
          <PrimaryButton
            label="Pause"
            tone="ghost"
            onPress={onPause}
            icon={<Pause size={16} color={colors.text} />}
          />
        ) : (
          <PrimaryButton
            label="Start"
            onPress={onStart}
            icon={<Play size={16} color="#052E16" />}
          />
        )}
        <PrimaryButton
          label="Skip to Next"
          tone="ghost"
          onPress={onSkip}
          icon={<SkipForward size={15} color={colors.text} />}
        />
      </View>

      <View style={styles.cooldownList}>
        {COOLDOWN_ROUTINES.map((item, itemIndex) => (
          <View
            key={item.id}
            style={[
              styles.cooldownRow,
              itemIndex === index && styles.cooldownRowActive,
            ]}
          >
            <Text
              style={[
                styles.cooldownRowText,
                itemIndex === index && styles.cooldownRowTextActive,
              ]}
            >
              {item.title}
            </Text>
            <Text style={styles.cooldownRowTime}>{formatDuration(item.seconds)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function SummaryPhase({
  session,
  totals,
  summary,
  onIncrease,
  onAdvance,
  onPin,
  onDone,
  advancePending,
}: {
  session: ActiveSession;
  totals: {
    durationSeconds: number;
    setsCompleted: number;
    totalReps: number;
    totalHoldSeconds: number;
    exercisesTrained: number;
  };
  summary: CommitResult | null;
  onIncrease: (exerciseId: string) => void;
  onAdvance: (exerciseId: string) => void;
  onPin: (badgeId: string) => void;
  onDone: () => void;
  advancePending: string | null;
}) {
  const xpEarned = summary?.xpEarned ?? session.xpAwarded;
  const unlocked = summary?.unlockedBadgeIds ?? session.unlockedBadgeIds;

  const trainedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const set of session.loggedSets) {
      if (set.kind === 'main') ids.add(set.exerciseId);
    }
    return Array.from(ids);
  }, [session.loggedSets]);

  return (
    <View style={styles.phaseWrap}>
      <Text style={styles.phaseEyebrow}>SESSION COMPLETE</Text>
      <Text style={styles.phaseTitle}>Session Summary</Text>

      <Card style={styles.summaryCard}>
        <View style={styles.summaryGrid}>
          <SummaryStat label="Time" value={formatDuration(totals.durationSeconds)} />
          <SummaryStat label="Sets" value={String(totals.setsCompleted)} />
          <SummaryStat label="Reps" value={String(totals.totalReps)} />
          <SummaryStat label="Hold" value={`${totals.totalHoldSeconds}s`} />
          <SummaryStat label="Exercises" value={String(totals.exercisesTrained)} />
          <SummaryStat label="XP earned" value={`+${xpEarned}`} accent />
        </View>
      </Card>

      {unlocked.length > 0 ? (
        <>
          <SectionTitle
            title="Badge Unlocked!"
            subtitle="Pin it to your profile showcase"
          />
          <View style={styles.badgeRow}>
            {unlocked.map((badgeId) => {
              const exerciseId = badgeId.replace(/^badge_/, '');
              const exercise = getExerciseById(exerciseId);
              if (!exercise) return null;
              const definition = getBadgeDefinition(exercise);
              return (
                <View key={badgeId} style={styles.badgeItem}>
                  <ExerciseBadge badge={definition} size={78} />
                  <Text style={styles.badgeName}>{definition.title}</Text>
                  <Pressable style={styles.pinButton} onPress={() => onPin(badgeId)}>
                    <Award size={13} color={colors.bg} />
                    <Text style={styles.pinButtonText}>Pin to Profile</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {trainedIds.length > 0 ? (
        <>
          <SectionTitle title="Progression Choice" subtitle="What do you want next?" />
          {trainedIds.map((exerciseId) => {
            const exercise = getExerciseById(exerciseId);
            if (!exercise) return null;
            return (
              <Card key={exerciseId} style={styles.choiceCard}>
                <View style={styles.choiceHeader}>
                  <Sparkles size={15} color={colors.accent} />
                  <Text style={styles.choiceExercise}>{exercise.name}</Text>
                </View>
                <Pressable
                  style={styles.choiceRow}
                  onPress={() => onIncrease(exerciseId)}
                >
                  <View style={styles.choiceTextWrap}>
                    <Text style={styles.choiceTitle}>Increase Reps / Hold</Text>
                    <Text style={styles.choiceDescription}>
                      +2 reps or +5 seconds for the next session.
                    </Text>
                  </View>
                  <ChevronRight size={17} color={colors.accent} />
                </Pressable>
                <Pressable
                  style={[
                    styles.choiceRow,
                    advancePending === exerciseId && styles.choiceRowPending,
                  ]}
                  disabled={advancePending !== null}
                  onPress={() => onAdvance(exerciseId)}
                >
                  <View style={styles.choiceTextWrap}>
                    <Text style={styles.choiceTitle}>
                      {advancePending === exerciseId
                        ? 'Loading next level…'
                        : 'Move to Next Level'}
                    </Text>
                    <Text style={styles.choiceDescription}>
                      Advance along your path to the next progression.
                    </Text>
                  </View>
                  <ChevronRight size={17} color={colors.accent} />
                </Pressable>
              </Card>
            );
          })}
        </>
      ) : null}

      <View style={styles.streakNote}>
        <Flame size={15} color={colors.warn} />
        <Text style={styles.streakNoteText}>
          Session recorded — your streak has been updated.
        </Text>
      </View>

      <PrimaryButton
        label="Finish"
        onPress={onDone}
        icon={<Text style={styles.checkGlyph}>✓</Text>}
      />
    </View>
  );
}

function SummaryStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.summaryStat}>
      <Text style={[styles.summaryValue, accent && { color: colors.accent }]}>
        {value}
      </Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function MistakeModal({
  visible,
  exercise,
  activeMistakeId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  exercise: Exercise | null;
  activeMistakeId: string | null;
  onSelect: (mistakeId: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalSheet} onPress={() => undefined}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Form & Mistakes</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <X size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          {exercise ? (
            <>
              {exercise.common_mistakes.map((mistake) => (
                <Pressable
                  key={mistake.mistake_id}
                  style={[
                    styles.mistakeCard,
                    activeMistakeId === mistake.mistake_id && styles.mistakeCardActive,
                  ]}
                  onPress={() => onSelect(mistake.mistake_id)}
                >
                  <View style={styles.mistakeHeader}>
                    <AlertTriangle size={15} color={colors.danger} />
                    <Text style={styles.mistakeTitle}>{mistake.title}</Text>
                  </View>
                  <Text style={styles.mistakeWhy}>{mistake.why_it_matters}</Text>
                  <Text style={[styles.mistakeWhy, { color: colors.accent }]}>
                    {mistake.fix}
                  </Text>
                </Pressable>
              ))}
            </>
          ) : (
            <Text style={styles.modalSubtitle}>No exercise selected.</Text>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  headerBlock: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  headerTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 44,
    justifyContent: 'flex-end',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cueButton: {
    padding: 2,
  },
  headerTimerText: {
    color: colors.textFaint,
    fontSize: 12,
    fontWeight: '700',
  },
  phaseBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: 16,
  },
  phaseWrap: {
    gap: spacing.md,
  },
  phaseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phaseEyebrow: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  phaseTitle: {
    color: colors.text,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
  },
  rankPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  rankPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  mannequinCard: {
    alignItems: 'center',
  },
  cueBox: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  cueLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  cueText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  smallButtonText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  repsRow: {
    gap: spacing.sm,
  },
  repsLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperInput: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: 'center',
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  waitNote: {
    paddingVertical: spacing.sm,
  },
  waitText: {
    color: colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
  },
  targetBox: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  targetLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  targetValue: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    marginTop: 2,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.sm,
  },
  linkText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  cooldownList: {
    gap: 6,
  },
  cooldownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.cardAlt,
  },
  cooldownRowActive: {
    borderWidth: 1,
    borderColor: colors.info,
  },
  cooldownRowText: {
    color: colors.textFaint,
    fontSize: 13,
    flex: 1,
  },
  cooldownRowTextActive: {
    color: colors.text,
    fontWeight: '700',
  },
  cooldownRowTime: {
    color: colors.textFaint,
    fontSize: 12,
  },
  summaryCard: {
    gap: spacing.md,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  summaryStat: {
    width: '30%',
    minWidth: 92,
    flexGrow: 1,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
  },
  summaryLabel: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  badgeItem: {
    alignItems: 'center',
    gap: 6,
    width: 150,
  },
  badgeName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  pinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  pinButtonText: {
    color: colors.bg,
    fontSize: 11,
    fontWeight: '800',
  },
  choiceCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  choiceExercise: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  choiceRowPending: {
    opacity: 0.6,
  },
  choiceTextWrap: {
    flex: 1,
  },
  choiceTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  choiceDescription: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  streakNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
  },
  streakNoteText: {
    color: colors.textFaint,
    fontSize: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  noticeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noticeDetail: {
    color: colors.textFaint,
    fontSize: 12,
    lineHeight: 17,
  },
  noticeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  noticeSecondary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noticePrimary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  noticePrimaryText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  cancelButton: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  cancelText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  mistakeCard: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  mistakeCardActive: {
    borderColor: colors.danger,
  },
  mistakeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mistakeTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  mistakeWhy: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  checkGlyph: {
    color: '#052E16',
    fontSize: 16,
    fontWeight: '900',
  },
});
