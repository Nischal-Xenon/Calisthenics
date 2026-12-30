/**
 * The cool-down block that closes every guided session.
 *
 * It is a plain typed constant — no database file, no network call — so the
 * routine is identical for every athlete and every session, and can be
 * rendered offline.
 */

export interface CooldownRoutine {
  /** Stable id, also used as the persistence key for the checklist. */
  id: string;
  /** Display title of the stretch. */
  title: string;
  /** How long the countdown runs, in seconds. */
  seconds: number;
  /** True when the item is performed on each side (30 s per side). */
  perSide: boolean;
  /** One-line breathing guidance shown next to the timer. */
  breathing: string;
  /** One-line coaching cue describing the position. */
  cue: string;
}

export const COOLDOWN_ROUTINES: CooldownRoutine[] = [
  {
    id: 'wrist_forearm_release',
    title: 'Wrist & Forearm Release',
    seconds: 30,
    perSide: false,
    breathing: 'Inhale through the nose, exhale slowly through the mouth.',
    cue: 'Lock one elbow straight, palm up, and gently draw the fingers back with the other hand.',
  },
  {
    id: 'chest_shoulder_opener',
    title: 'Chest & Front-Shoulder Opener',
    seconds: 30,
    perSide: false,
    breathing: 'Breathe into the front of your chest, let the shoulders roll back.',
    cue: 'Hands behind the lower back, chest tall, and gently squeeze the shoulder blades together.',
  },
  {
    id: 'childs_pose_upper_back',
    title: "Child's Pose / Upper Back Decompression",
    seconds: 40,
    perSide: false,
    breathing: 'Long exhales — each one lets the upper back widen.',
    cue: 'Kneel, walk the hands forward, sink the hips to the heels and let the head hang heavy.',
  },
  {
    id: 'standing_quad_hamstring',
    title: 'Standing Quad / Hamstring Stretch',
    seconds: 30,
    perSide: true,
    breathing: 'Slow, even breaths — hold the shape without holding your breath.',
    cue: 'Heel to glute for the quad, then hinge and soften the knee for the hamstring. Swap sides.',
  },
];

/** The total length of the cool-down block in seconds. */
export const COOLDOWN_TOTAL_SECONDS = COOLDOWN_ROUTINES.reduce(
  (sum, item) => sum + item.seconds,
  0
);

/** The cool-down block rendered as a title, e.g. `4 items · 2 min 10 s`. */
export const COOLDOWN_SUMMARY = `${COOLDOWN_ROUTINES.length} items · ${formatDuration(
  COOLDOWN_TOTAL_SECONDS
)}`;

/** Formats a number of seconds as `m s` (or `s` when under a minute). */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder === 0 ? `${minutes} min` : `${minutes}m ${remainder}s`;
}
