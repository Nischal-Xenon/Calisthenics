import { Platform } from 'react-native';
import { useEffect, useRef } from 'react';

import { localStore, readJson, writeJson } from './storage';

/**
 * Local-only cue settings and helpers for the Guided Session Player.
 *
 * Everything here is best-effort: a device without haptics, a browser that
 * blocks audio, or any other failure must never interrupt a workout.
 */

const CUES_KEY = 'calisthenics.cues.v1';

/** Default is on, so the first session already has audio/haptic feedback. */
export async function readCuesEnabled(): Promise<boolean> {
  return readJson<boolean>(localStore, CUES_KEY, true);
}

export async function writeCuesEnabled(enabled: boolean): Promise<void> {
  await writeJson(localStore, CUES_KEY, enabled);
}

/** A short haptic buzz; `done` uses a stronger success notification. */
async function playHaptic(kind: 'tick' | 'done'): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const Haptics = await import('expo-haptics');
    if (kind === 'done') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Haptics are a nicety; the session must work without them.
  }
}

/**
 * A tiny synthesized chime using the Web Audio API.
 *
 * There is no bundled audio dependency on purpose: on native (and anywhere
 * `AudioContext` is unavailable) this is a safe no-op, so Expo SDK 54 can never
 * be broken by an audio module.
 */
function playChime(): void {
  try {
    interface MinimalOscillator {
      type: string;
      frequency: { value: number };
      connect: (node: unknown) => void;
      start: (when: number) => void;
      stop: (when: number) => void;
    }
    interface MinimalGain {
      gain: {
        setValueAtTime: (value: number, when: number) => void;
        exponentialRampToValueAtTime: (value: number, when: number) => void;
      };
      connect: (node: unknown) => void;
    }
    interface MinimalAudioContext {
      currentTime: number;
      destination: unknown;
      createOscillator: () => MinimalOscillator;
      createGain: () => MinimalGain;
      close: () => unknown;
    }

    const globalAny = globalThis as unknown as {
      AudioContext?: new () => MinimalAudioContext;
      webkitAudioContext?: new () => MinimalAudioContext;
    };
    const AudioCtor = globalAny.AudioContext ?? globalAny.webkitAudioContext;
    if (!AudioCtor) return;

    const ctx = new AudioCtor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
    setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }, 400);
  } catch {
    // Web audio is optional.
  }
}

/** Fires the cue for the final 3, 2, 1 seconds and the completion moment. */
export function fireCue(kind: 'tick' | 'done'): void {
  void playHaptic(kind);
  if (kind === 'done') playChime();
}

/**
 * Watches a countdown and cues the last three seconds plus completion.
 *
 * It is intentionally tolerant of pauses: cues only fire while the clock is
 * running (or exactly when it reaches zero), never when the user scrubs the
 * slider or rewinds the timer.
 */
export function useTimerCues(
  remaining: number,
  running: boolean,
  enabled: boolean
): void {
  const previousRef = useRef<number | null>(null);

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = remaining;

    if (!enabled) return;
    if (previous === null || previous === remaining) return;
    if (!running && remaining !== 0) return;

    if (remaining === 0) {
      fireCue('done');
    } else if (remaining === 3 || remaining === 2 || remaining === 1) {
      fireCue('tick');
    }
  }, [remaining, running, enabled]);
}
