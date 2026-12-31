import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, radius, spacing } from '../theme';

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

export interface Countdown {
  /** Seconds left on the clock. */
  remaining: number;
  /** The full length of the countdown in seconds. */
  duration: number;
  /** True while the clock is ticking. */
  running: boolean;
  /** Starts (or resumes) the countdown. */
  start: () => void;
  /** Pauses the countdown, keeping the remaining time. */
  pause: () => void;
  /** Stops and rewinds to the original duration. */
  reset: () => void;
  /** Adds (or removes) seconds — used by the rest timer's ±15s buttons. */
  adjust: (deltaSeconds: number) => void;
  /** Sets the duration without starting the clock. */
  setDuration: (seconds: number) => void;
  /**
   * Reads the remaining time synchronously.
   *
   * The React state lags one render behind, so this is used when the exact
   * remaining time matters — e.g. working out how long a hold actually lasted.
   */
  readRemaining: () => number;
}

/**
 * A pause/resume countdown timer.
 *
 * The clock is driven by wall-clock timestamps rather than by counting
 * intervals, so it stays accurate even when the app is briefly backgrounded.
 */
export function useCountdown(
  totalSeconds: number,
  onComplete?: () => void
): Countdown {
  const [remaining, setRemaining] = useState(Math.max(0, totalSeconds));
  const [duration, setDurationValue] = useState(Math.max(0, totalSeconds));
  const [running, setRunning] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const completeRef = useRef<(() => void) | undefined>(onComplete);
  const durationRef = useRef(totalSeconds);
  /**
   * The remaining time is mirrored in a ref so the imperative helpers can
   * read and write it without relying on a state updater — updater functions
   * must stay pure, because React may invoke them more than once.
   */
  const remainingRef = useRef(Math.max(0, totalSeconds));

  completeRef.current = onComplete;

  const applyRemaining = useCallback((seconds: number) => {
    remainingRef.current = seconds;
    setRemaining(seconds);
  }, []);

  useEffect(() => {
    durationRef.current = totalSeconds;
    setDurationValue(Math.max(0, totalSeconds));
    applyRemaining(Math.max(0, totalSeconds));
  }, [totalSeconds, applyRemaining]);

  useEffect(() => {
    if (!running) return;

    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      applyRemaining(left);
      if (left <= 0) {
        deadlineRef.current = null;
        setRunning(false);
        completeRef.current?.();
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [running, applyRemaining]);

  const start = useCallback(() => {
    const seconds =
      remainingRef.current > 0 ? remainingRef.current : durationRef.current;
    remainingRef.current = seconds;
    deadlineRef.current = Date.now() + seconds * 1000;
    setRemaining(seconds);
    setRunning(true);
  }, []);

  const pause = useCallback(() => {
    const deadline = deadlineRef.current;
    if (deadline !== null) {
      // Freeze the clock at the exact moment it was paused.
      applyRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }
    deadlineRef.current = null;
    setRunning(false);
  }, [applyRemaining]);

  const reset = useCallback(() => {
    deadlineRef.current = null;
    setRunning(false);
    applyRemaining(durationRef.current);
  }, [applyRemaining]);

  const adjust = useCallback(
    (deltaSeconds: number) => {
      const next = Math.max(0, remainingRef.current + deltaSeconds);
      applyRemaining(next);
      if (running && deadlineRef.current !== null) {
        deadlineRef.current = Date.now() + next * 1000;
      }
    },
    [running, applyRemaining]
  );

  const setDuration = useCallback(
    (seconds: number) => {
      durationRef.current = Math.max(0, seconds);
      setDurationValue(Math.max(0, seconds));
      deadlineRef.current = null;
      setRunning(false);
      applyRemaining(Math.max(0, seconds));
    },
    [applyRemaining]
  );

  const readRemaining = useCallback(() => remainingRef.current, []);

  return {
    remaining,
    duration,
    running,
    start,
    pause,
    reset,
    adjust,
    setDuration,
    readRemaining,
  };
}

export interface Stopwatch {
  /** Seconds elapsed since the watch was started. */
  elapsed: number;
  running: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

/**
 * An elapsed-time stopwatch, used to time a rep-based set.
 */
export function useStopwatch(): Stopwatch {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const baseRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const startedAt = startedAtRef.current;
      if (startedAt === null) return;
      setElapsed(baseRef.current + Math.floor((Date.now() - startedAt) / 1000));
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [running]);

  const start = useCallback(() => {
    if (startedAtRef.current !== null) return;
    startedAtRef.current = Date.now();
    setRunning(true);
  }, []);

  const pause = useCallback(() => {
    if (startedAtRef.current === null) return;
    baseRef.current = baseRef.current + Math.floor((Date.now() - startedAtRef.current) / 1000);
    startedAtRef.current = null;
    setRunning(false);
    setElapsed(baseRef.current);
  }, []);

  const reset = useCallback(() => {
    startedAtRef.current = null;
    baseRef.current = 0;
    setRunning(false);
    setElapsed(0);
  }, []);

  return { elapsed, running, start, pause, reset };
}

/* ------------------------------------------------------------------ */
/* Presentation                                                        */
/* ------------------------------------------------------------------ */

/** Formats seconds as `m:ss` (or `ss` under a minute). */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes === 0) return String(remainder).padStart(2, '0');
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export interface BigTimerProps {
  seconds: number;
  label?: string;
  tint?: string;
  /** Renders the timer in a large, high-contrast style. */
  large?: boolean;
  /** Shows a subtle pulsing ring (used for holds and rest). */
  pulsing?: boolean;
  /**
   * The full length of the countdown, used to draw the progress ring.
   * When omitted no ring is drawn.
   */
  duration?: number;
  /**
   * The semantic mode of the timer. It drives the progress-ring colour:
   * rest is blue, hold is green, cool-down is violet.
   */
  variant?: 'rest' | 'hold' | 'cooldown' | 'neutral';
}

/** The ring colour for each timer mode. */
const RING_COLORS: Record<NonNullable<BigTimerProps['variant']>, string> = {
  rest: '#38BDF8',
  hold: '#22C55E',
  cooldown: '#8B5CF6',
  neutral: '#38BDF8',
};

/** The colour the ring turns into during the final seconds. */
const FINAL_SECONDS_COLOR = '#F59E0B';
/** How many seconds at the end of a countdown trigger the amber warning. */
const FINAL_SECONDS = 5;

const RING_SIZE = 220;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;

/**
 * `adjustsFontSizeToFit` only works on iOS, so the readout is scaled
 * explicitly for Android/Web: a plain seconds value (1–2 digits) is huge,
 * while `m:ss` needs a smaller size to stay inside the ring.
 */
function ringFontSize(seconds: number): number {
  return seconds >= 60 ? 52 : 80;
}

/**
 * The large, high-contrast timer readout used across the session player.
 *
 * The number is deliberately huge (88pt) so it can be read from across the
 * room, and it sits inside a circular SVG progress ring that drains as the
 * countdown runs down. The ring turns amber during the final five seconds.
 */
export function BigTimer({
  seconds,
  label,
  tint = colors.accent,
  large = true,
  pulsing = false,
  duration,
  variant = 'neutral',
}: BigTimerProps) {
  const total = Math.max(0, duration ?? 0);
  const progress = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0;
  const showRing = total > 0;

  const baseRing = RING_COLORS[variant] ?? RING_COLORS.neutral;
  const isFinal = total > 0 && seconds <= FINAL_SECONDS && seconds > 0;
  const ringColor = isFinal ? FINAL_SECONDS_COLOR : baseRing;
  const numberColor = showRing ? ringColor : tint;

  const circumference = 2 * Math.PI * RING_RADIUS;
  const dashOffset = circumference * (1 - progress);
  const readoutSize = ringFontSize(seconds);

  return (
    <View style={[styles.timerWrap, pulsing && styles.timerPulsing]}>
      {label ? <Text style={styles.timerLabel}>{label}</Text> : null}

      {showRing ? (
        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.border}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={ringColor}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringLabel} pointerEvents="none">
            <Text
              style={[
                large ? styles.timerLarge : styles.timerSmall,
                large && {
                  fontSize: readoutSize,
                  lineHeight: Math.round(readoutSize * 1.1),
                },
                { color: numberColor },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatClock(seconds)}
            </Text>
          </View>
        </View>
      ) : (
        <Text
          style={[
            large ? styles.timerLarge : styles.timerSmall,
            { color: numberColor },
          ]}
        >
          {formatClock(seconds)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  timerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
    minWidth: 160,
  },
  timerPulsing: {
    borderColor: colors.accent,
  },
  timerLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  timerLarge: {
    fontSize: 88,
    lineHeight: 96,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  timerSmall: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
