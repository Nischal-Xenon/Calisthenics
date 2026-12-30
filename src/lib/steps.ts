import { Platform } from 'react-native';

/**
 * Step & distance tracking.
 *
 * The app never talks to a vendor SDK directly: it consumes a `StepProvider`.
 * Native HealthKit / Health Connect can be plugged in later by implementing
 * the same interface, without touching XP, quests or any other game logic.
 *
 * Everything here is deterministic and offline-capable. There is no AI and no
 * server round-trip involved in computing distance or guarding XP.
 */

/** Where a reading came from. */
export type StepSource = 'hardware_pedometer' | 'manual_unavailable';

/** A single cumulative step reading from a provider. */
export interface StepReading {
  /** Cumulative steps since the provider's start date. */
  steps: number;
  /** Epoch milliseconds when the reading was taken. */
  timestamp: number;
}

/**
 * The pluggable interface every step source must implement.
 */
export interface StepProvider {
  /** Identifies the source for anti-cheat auditing. */
  readonly source: StepSource;
  /** True when this provider can actually produce readings. */
  isAvailable(): Promise<boolean>;
  /** Requests OS permission. Resolves false when denied. */
  requestPermission(): Promise<boolean>;
  /** Starts streaming readings. */
  start(onReading: (reading: StepReading) => void): Promise<void>;
  /** Stops streaming readings. */
  stop(): void;
  /** Reads the cumulative step count since `start`. */
  getStepCountAsync(start: Date): Promise<number>;
}

/* ------------------------------------------------------------------ */
/* Distance model                                                      */
/* ------------------------------------------------------------------ */

/** Default step length (cm) per metre of height, by sex. */
export const STEP_LENGTH_RATIOS = {
  male: 0.415,
  female: 0.413,
  neutral: 0.414,
} as const;

export type StepLengthSex = keyof typeof STEP_LENGTH_RATIOS;

/**
 * The default step length in centimetres for an athlete's height and sex.
 * Returns `null` when height is unknown.
 */
export function defaultStepLengthCm(
  heightCm: number | null,
  sex: StepLengthSex | null | undefined
): number | null {
  if (!heightCm || heightCm <= 0) return null;
  const ratio = sex && sex in STEP_LENGTH_RATIOS ? STEP_LENGTH_RATIOS[sex] : STEP_LENGTH_RATIOS.neutral;
  return heightCm * ratio;
}

/**
 * The effective step length for an athlete: a calibrated value always wins,
 * otherwise the height/sex default is used.
 */
export function effectiveStepLengthCm(input: {
  heightCm: number | null;
  sex: StepLengthSex | null | undefined;
  calibratedStepLengthCm: number | null;
}): number | null {
  if (
    input.calibratedStepLengthCm !== null &&
    input.calibratedStepLengthCm !== undefined &&
    input.calibratedStepLengthCm > 0
  ) {
    return input.calibratedStepLengthCm;
  }
  return defaultStepLengthCm(input.heightCm, input.sex);
}

/**
 * Converts a step count into kilometres using the athlete's step length.
 */
export function stepsToDistanceKm(steps: number, stepLengthCm: number | null): number {
  if (!stepLengthCm || stepLengthCm <= 0 || steps <= 0) return 0;
  return (steps * stepLengthCm) / 100000;
}

/** Formats a kilometre value in the athlete's preferred unit system. */
export function formatDistance(
  distanceKm: number,
  unitPreference: 'metric' | 'imperial'
): { value: string; unit: string } {
  if (unitPreference === 'imperial') {
    const miles = distanceKm * 0.621371;
    return { value: miles.toFixed(2), unit: 'mi' };
  }
  return { value: distanceKm.toFixed(2), unit: 'km' };
}

/* ------------------------------------------------------------------ */
/* Anti-cheat guardrails                                               */
/* ------------------------------------------------------------------ */

/** Steps above this daily count still display, but earn no extra XP. */
export const MAX_STEPS_PER_DAY_XP = 15000;

/** The maximum believable pace, in steps per minute. */
export const MAX_STEPS_PER_MINUTE = 250;

/** Steps that only count towards XP, capped at the daily limit. */
export function creditedSteps(steps: number): number {
  if (!Number.isFinite(steps) || steps <= 0) return 0;
  return Math.min(Math.floor(steps), MAX_STEPS_PER_DAY_XP);
}

/**
 * True when the jump between two readings is physically impossible.
 *
 * A reading is a spike when the implied pace exceeds
 * {@link MAX_STEPS_PER_MINUTE} steps per minute.
 */
export function isVelocitySpike(
  previous: StepReading | null,
  next: StepReading
): boolean {
  if (!previous) return false;
  const deltaSteps = next.steps - previous.steps;
  if (deltaSteps <= 0) return false;
  const deltaMinutes = (next.timestamp - previous.timestamp) / 60000;
  if (deltaMinutes <= 0) return true;
  return deltaSteps / deltaMinutes > MAX_STEPS_PER_MINUTE;
}

/**
 * The result of folding a new reading into the day's step total.
 */
export interface StepAccumulator {
  /** Steps accepted for display. */
  steps: number;
  /** Steps that qualify for XP (capped). */
  creditedSteps: number;
  /** True when a spike was detected and the reading was rejected. */
  flagged: boolean;
  /** Number of rejected readings today. */
  rejectedReadings: number;
}

/**
 * Folds a reading into a day's accumulator, rejecting impossible velocity
 * spikes. Rejected readings never increase the step count.
 */
export function accumulateReading(
  accumulator: StepAccumulator,
  previousReading: StepReading | null,
  reading: StepReading
): { accumulator: StepAccumulator; reading: StepReading | null } {
  if (isVelocitySpike(previousReading, reading)) {
    return {
      accumulator: {
        ...accumulator,
        flagged: true,
        rejectedReadings: accumulator.rejectedReadings + 1,
      },
      reading: previousReading,
    };
  }

  const steps = Math.max(accumulator.steps, Math.floor(reading.steps));
  return {
    accumulator: {
      ...accumulator,
      steps,
      creditedSteps: creditedSteps(steps),
    },
    reading,
  };
}

/** An empty accumulator for a fresh day. */
export function emptyAccumulator(): StepAccumulator {
  return { steps: 0, creditedSteps: 0, flagged: false, rejectedReadings: 0 };
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

/**
 * A provider used when no hardware pedometer is reachable (web, simulator,
 * denied permission). It reports zero steps and marks the source as
 * `manual_unavailable` so XP is never credited from an unverifiable source.
 */
export const unavailableStepProvider: StepProvider = {
  source: 'manual_unavailable',
  async isAvailable() {
    return false;
  },
  async requestPermission() {
    return false;
  },
  async start() {
    // No-op: there is nothing to stream.
  },
  stop() {
    // No-op.
  },
  async getStepCountAsync() {
    return 0;
  },
};

/**
 * The native pedometer provider, backed by `expo-sensors`.
 *
 * On web (and anywhere else the native module is unavailable) it degrades to
 * {@link unavailableStepProvider} instead of throwing.
 */
export function createPedometerProvider(): StepProvider {
  if (Platform.OS === 'web') return unavailableStepProvider;

  let Pedometer: typeof import('expo-sensors').Pedometer | null = null;
  try {
    // Required lazily so web bundles never pull in the native module.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    Pedometer = require('expo-sensors').Pedometer as typeof import('expo-sensors').Pedometer;
  } catch {
    Pedometer = null;
  }

  if (!Pedometer) return unavailableStepProvider;

  let subscription: { remove: () => void } | null = null;
  // `watchStepCount` reports deltas, so we keep a running session total and
  // emit cumulative readings that `accumulateReading` understands.
  let sessionSteps = 0;

  return {
    source: 'hardware_pedometer',
    async isAvailable() {
      try {
        return await Pedometer.isAvailableAsync();
      } catch {
        return false;
      }
    },
    async requestPermission() {
      try {
        const status = await Pedometer.requestPermissionsAsync();
        return status.granted === true;
      } catch {
        return false;
      }
    },
    async start(onReading) {
      try {
        sessionSteps = 0;
        subscription = Pedometer.watchStepCount((result) => {
          sessionSteps += result.steps;
          onReading({ steps: sessionSteps, timestamp: Date.now() });
        });
      } catch {
        subscription = null;
      }
    },
    stop() {
      subscription?.remove();
      subscription = null;
    },
    async getStepCountAsync(start) {
      try {
        const result = await Pedometer.getStepCountAsync(start, new Date());
        return result.steps;
      } catch {
        return 0;
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Stride calibration                                                  */
/* ------------------------------------------------------------------ */

/**
 * Computes a calibrated step length in centimetres.
 *
 * Either direction works:
 * - known steps over a known distance → `steps / (distance_cm / 100)`
 * - known distance over counted steps → `(distance_cm / 100) / steps`
 */
export function computeCalibratedStepLengthCm(
  steps: number,
  distanceMeters: number
): number | null {
  if (!Number.isFinite(steps) || steps <= 0) return null;
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return null;
  const distanceCm = distanceMeters * 100;
  const stepLength = distanceCm / steps;
  // Guard against absurd values (roughly 20 cm – 250 cm per step).
  if (stepLength < 20 || stepLength > 250) return null;
  return Math.round(stepLength * 10) / 10;
}
