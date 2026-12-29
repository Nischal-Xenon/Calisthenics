import {
  AnimationKeyframe,
  ExerciseAnimation,
  JointName,
  MistakeAnimation,
} from '../data/exercises';

export interface JointAngles {
  shoulder: number;
  elbow: number;
  wrist: number;
  hip: number;
  knee: number;
}

const KEY_CHANNELS: (keyof JointAngles)[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee'];

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeAngle(a: number): number {
  let value = a % 360;
  if (value < 0) value += 360;
  return value;
}

/** Interpolates the keyframe track at normalized time `t` (0..1). */
export function sampleKeyframes(keyframes: AnimationKeyframe[], t: number): JointAngles {
  if (keyframes.length === 0) {
    return { shoulder: 0, elbow: 180, wrist: 0, hip: 180, knee: 180 };
  }
  if (keyframes.length === 1) return { ...keyframes[0] };

  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  let prev = keyframes[0];
  let next = keyframes[keyframes.length - 1];

  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = next.t - prev.t;
  const local = span <= 0 ? 0 : (clamped - prev.t) / span;
  const out = {} as JointAngles;
  for (const channel of KEY_CHANNELS) {
    out[channel] = lerp(prev[channel], next[channel], local);
  }
  return out;
}

/** Applies a mistake animation's override angles on top of the sampled pose. */
export function applyMistake(
  angles: JointAngles,
  mistake: MistakeAnimation | undefined
): JointAngles {
  if (!mistake) return angles;
  const next = { ...angles };
  (Object.keys(mistake.override) as (keyof JointAngles)[]).forEach((key) => {
    const value = mistake.override[key];
    if (typeof value === 'number') next[key] = value;
  });
  return next;
}

export interface Point {
  x: number;
  y: number;
}

/** Side-view vector: 0° = up, 90° = forward (+x), 180° = down. */
export function sideVec(angleDeg: number, length: number): Point {
  const rad = (normalizeAngle(angleDeg) * Math.PI) / 180;
  return { x: Math.sin(rad) * length, y: -Math.cos(rad) * length };
}

/** Front-view vector: 0° = down, 90° = to the right, 180° = up. */
export function frontVec(angleDeg: number, length: number): Point {
  const rad = (normalizeAngle(angleDeg) * Math.PI) / 180;
  return { x: Math.sin(rad) * length, y: Math.cos(rad) * length };
}

export function addPoint(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function mirror(p: Point): Point {
  return { x: -p.x, y: p.y };
}

export const SEGMENT_LENGTHS = {
  torso: 44,
  upperArm: 29,
  forearm: 26,
  hand: 9,
  thigh: 37,
  shin: 35,
  foot: 12,
  head: 10,
};

export interface Chain {
  root: Point;
  mid: Point;
  end: Point;
  tip: Point;
}

export interface Skeleton {
  head: Point;
  neck: Point;
  chest: Point;
  pelvis: Point;
  lowerBack: Point;
  arm: Chain;
  leg: Chain;
}

/**
 * Angle conventions used by the renderer.
 *
 * SIDE view (sagittal plane, the person faces +x):
 *   0° = up, 90° = forward, 180° = down, 270° = backward.
 *   `torsoAxis` = direction from pelvis to chest.
 *   thigh    = torsoAxis + hip
 *   shin     = thigh + (180 - knee)
 *   upperArm = torsoAxis + 180 + shoulder
 *   forearm  = upperArm - (180 - elbow)
 *   hand     = forearm + (wrist - 90)
 *   toe      = shin - 90
 *
 * FRONT view (frontal plane):
 *   0° = down, 90° = to the right, 180° = up.
 *   upperArm = shoulder, forearm = upperArm + (180 - elbow),
 *   thigh = 180 - hip.
 */
export function buildSideSkeleton(angles: JointAngles, torsoAxis: number): Skeleton {
  const { torso, upperArm, forearm, hand, thigh, shin, foot, head } = SEGMENT_LENGTHS;
  const pelvis: Point = { x: 0, y: 0 };
  const chest = addPoint(pelvis, sideVec(torsoAxis, torso));
  const neck = addPoint(chest, sideVec(torsoAxis, 8));
  const headPoint = addPoint(neck, sideVec(torsoAxis, head + 2));
  const lowerBack = addPoint(pelvis, sideVec(torsoAxis, torso * 0.55));

  const upperArmAngle = torsoAxis + 180 + angles.shoulder;
  const elbowBend = 180 - angles.elbow;
  const foreArmAngle = upperArmAngle - elbowBend;
  const shoulder = chest;
  const elbow = addPoint(shoulder, sideVec(upperArmAngle, upperArm));
  const wrist = addPoint(elbow, sideVec(foreArmAngle, forearm));
  const handPoint = addPoint(wrist, sideVec(foreArmAngle + (angles.wrist - 90), hand));

  const thighAngle = torsoAxis + angles.hip;
  const shinAngle = thighAngle + (180 - angles.knee);
  const knee = addPoint(pelvis, sideVec(thighAngle, thigh));
  const ankle = addPoint(knee, sideVec(shinAngle, shin));
  // The toe points forward from the shin (the figure faces +x).
  const footPoint = addPoint(ankle, sideVec(shinAngle - 90, foot));

  return {
    head: headPoint,
    neck,
    chest,
    pelvis,
    lowerBack,
    arm: { root: shoulder, mid: elbow, end: wrist, tip: handPoint },
    leg: { root: pelvis, mid: knee, end: ankle, tip: footPoint },
  };
}

export function buildFrontSkeleton(angles: JointAngles, shoulderOffset = 0): Skeleton {
  const { torso, upperArm, forearm, hand, thigh, shin, foot, head } = SEGMENT_LENGTHS;
  const pelvis: Point = { x: 0, y: 0 };
  const chest = addPoint(pelvis, frontVec(180, torso));
  const neck = addPoint(chest, frontVec(180, 8));
  const headPoint = addPoint(neck, frontVec(180, head + 2));
  const lowerBack = addPoint(pelvis, frontVec(180, torso * 0.55));

  const shoulder = addPoint(chest, { x: -7, y: 0 });
  const upperArmAngle = angles.shoulder + shoulderOffset;
  const elbowBend = 180 - angles.elbow;
  const foreArmAngle = upperArmAngle + elbowBend;
  const elbow = addPoint(shoulder, frontVec(upperArmAngle, upperArm));
  const wrist = addPoint(elbow, frontVec(foreArmAngle, forearm));
  const handPoint = addPoint(wrist, frontVec(foreArmAngle + (angles.wrist - 90), hand));

  const thighAngle = 180 - angles.hip;
  const shinAngle = thighAngle - (180 - angles.knee);
  const knee = addPoint(pelvis, frontVec(thighAngle, thigh));
  const ankle = addPoint(knee, frontVec(shinAngle, shin));
  const footPoint = addPoint(ankle, frontVec(shinAngle + 90, foot));

  return {
    head: headPoint,
    neck,
    chest,
    pelvis,
    lowerBack,
    arm: { root: shoulder, mid: elbow, end: wrist, tip: handPoint },
    leg: { root: pelvis, mid: knee, end: ankle, tip: footPoint },
  };
}

export function mirrorChain(chain: Chain): Chain {
  return {
    root: mirror(chain.root),
    mid: mirror(chain.mid),
    end: mirror(chain.end),
    tip: mirror(chain.tip),
  };
}

export function jointPoint(skeleton: Skeleton, joint: JointName): Point | null {
  switch (joint) {
    case 'shoulder':
      return skeleton.arm.root;
    case 'elbow':
      return skeleton.arm.mid;
    case 'wrist':
      return skeleton.arm.end;
    case 'hip':
      return skeleton.leg.root;
    case 'knee':
      return skeleton.leg.mid;
    case 'neck':
      return skeleton.neck;
    case 'lower_back':
      return skeleton.lowerBack;
    default:
      return null;
  }
}

/** Lowest point of the figure, used to seat the mannequin on the floor line. */
export function lowestPoint(skeleton: Skeleton): number {
  return Math.max(
    skeleton.leg.tip.y,
    skeleton.leg.end.y,
    skeleton.leg.mid.y,
    skeleton.arm.tip.y,
    skeleton.pelvis.y,
    skeleton.chest.y,
    skeleton.head.y
  );
}

/** Lowest point of the lower body only (feet/legs contact with the ground). */
export function lowestLegPoint(skeleton: Skeleton): number {
  return Math.max(skeleton.leg.tip.y, skeleton.leg.end.y, skeleton.leg.mid.y);
}

export function translateSkeleton(skeleton: Skeleton, dy: number, dx = 0): Skeleton {
  const shift = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  return {
    head: shift(skeleton.head),
    neck: shift(skeleton.neck),
    chest: shift(skeleton.chest),
    pelvis: shift(skeleton.pelvis),
    lowerBack: shift(skeleton.lowerBack),
    arm: {
      root: shift(skeleton.arm.root),
      mid: shift(skeleton.arm.mid),
      end: shift(skeleton.arm.end),
      tip: shift(skeleton.arm.tip),
    },
    leg: {
      root: shift(skeleton.leg.root),
      mid: shift(skeleton.leg.mid),
      end: shift(skeleton.leg.end),
      tip: shift(skeleton.leg.tip),
    },
  };
}

/** Rotates a skeleton rigidly around a pivot (degrees, clockwise on screen). */
export function rotateSkeleton(
  skeleton: Skeleton,
  degrees: number,
  pivot: Point = skeleton.pelvis
): Skeleton {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot = (p: Point): Point => {
    const dx = p.x - pivot.x;
    const dy = p.y - pivot.y;
    return {
      x: pivot.x + dx * cos - dy * sin,
      y: pivot.y + dx * sin + dy * cos,
    };
  };
  return {
    head: rot(skeleton.head),
    neck: rot(skeleton.neck),
    chest: rot(skeleton.chest),
    pelvis: rot(skeleton.pelvis),
    lowerBack: rot(skeleton.lowerBack),
    arm: {
      root: rot(skeleton.arm.root),
      mid: rot(skeleton.arm.mid),
      end: rot(skeleton.arm.end),
      tip: rot(skeleton.arm.tip),
    },
    leg: {
      root: rot(skeleton.leg.root),
      mid: rot(skeleton.leg.mid),
      end: rot(skeleton.leg.end),
      tip: rot(skeleton.leg.tip),
    },
  };
}

/** Rotates only the leg chain about the hip, keeping the leg rigid. */
export function rotateLeg(skeleton: Skeleton, degrees: number): Skeleton {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pivot = skeleton.pelvis;
  const rot = (p: Point): Point => {
    const dx = p.x - pivot.x;
    const dy = p.y - pivot.y;
    return {
      x: pivot.x + dx * cos - dy * sin,
      y: pivot.y + dx * sin + dy * cos,
    };
  };
  return {
    ...skeleton,
    leg: {
      root: skeleton.leg.root,
      mid: rot(skeleton.leg.mid),
      end: rot(skeleton.leg.end),
      tip: rot(skeleton.leg.tip),
    },
  };
}

/**
 * Which body parts act as the ground supports.
 *
 * - `auto`    : seat the figure on its lowest point.
 * - `feet`    : seat the figure on its feet only (standing poses).
 * - `hang`    : hang from the hands (bar work); feet stay off the floor.
 * - `hands-feet` / `hands-knees`: the two listed contacts share the ground.
 */
export type SupportMode = 'auto' | 'feet' | 'hang' | 'hands-feet' | 'hands-knees';

export interface BodyProfile {
  /** Direction from pelvis to chest in the side-view convention. */
  torsoAxis: number;
  /** Draws the mirrored limb so the figure reads as facing the camera. */
  symmetrical: boolean;
  /** Ground contact behaviour. */
  support?: SupportMode;
  /** Front-view shoulder transform (applied to the raw shoulder angle). */
  frontShoulderOffset?: number;
  /** Where a wall/box prop should be anchored. */
  propAnchor?: 'hand' | 'body' | 'behind';
  /**
   * When set, the torso axis is derived automatically by minimising the leg
   * correction needed to level the support contacts.
   */
  autoAxis?: boolean;
}

/**
 * Static posture per exercise. Joint articulation still comes entirely from
 * `animation.keyframes`; this table only fixes the torso orientation and the
 * ground contacts so the silhouette reads correctly.
 */
export const BODY_PROFILES: Record<string, BodyProfile> = {
  wrist_01_gentle_circles: { torsoAxis: 0, symmetrical: true, support: 'feet' },
  wrist_02_quadruped_rocks: {
    torsoAxis: 80,
    symmetrical: false,
    support: 'hands-feet',
    autoAxis: true,
  },
  wrist_03_scapular_pushup: {
    torsoAxis: 80,
    symmetrical: false,
    support: 'hands-knees',
    autoAxis: true,
  },
  push_01_wall_pushup: { torsoAxis: 0, symmetrical: false, support: 'feet' },
  push_02_incline_pushup: { torsoAxis: 45, symmetrical: false, support: 'feet' },
  push_03_knee_pushup: {
    torsoAxis: 45,
    symmetrical: false,
    support: 'hands-knees',
    autoAxis: true,
  },
  push_04_half_pushup: {
    torsoAxis: 75,
    symmetrical: false,
    support: 'hands-feet',
    autoAxis: true,
  },
  push_05_full_pushup: {
    torsoAxis: 75,
    symmetrical: false,
    support: 'hands-feet',
    autoAxis: true,
  },
  pull_01_band_pull_apart: { torsoAxis: 0, symmetrical: true, support: 'feet' },
  pull_02_wall_slide: { torsoAxis: 0, symmetrical: true, support: 'feet' },
  pull_03_incline_row: { torsoAxis: 40, symmetrical: false, support: 'feet' },
  pull_04_dead_hang: { torsoAxis: 0, symmetrical: false, support: 'hang' },
  pull_05_scapular_pull: { torsoAxis: 0, symmetrical: false, support: 'hang' },
  core_01_dead_bug: { torsoAxis: 270, symmetrical: false, support: 'auto' },
  core_02_forearm_plank: {
    torsoAxis: 85,
    symmetrical: false,
    support: 'hands-feet',
    autoAxis: true,
  },
  core_03_side_plank: {
    torsoAxis: 0,
    symmetrical: true,
    frontShoulderOffset: 90,
    support: 'auto',
  },
  core_04_hollow_body_tuck: { torsoAxis: 270, symmetrical: false, support: 'auto' },
  legs_01_glute_bridge: { torsoAxis: 270, symmetrical: false, support: 'auto' },
  legs_02_assisted_squat: { torsoAxis: 0, symmetrical: false, support: 'feet' },
  legs_03_bodyweight_squat: { torsoAxis: 0, symmetrical: false, support: 'feet' },
  legs_04_tibialis_raise: { torsoAxis: 0, symmetrical: false, support: 'feet' },
  legs_05_split_squat: { torsoAxis: 0, symmetrical: false, support: 'feet' },
};

export const DEFAULT_PROFILE: BodyProfile = {
  torsoAxis: 0,
  symmetrical: false,
  support: 'auto',
};

/** The ground contact point on the leg side for a support mode. */
export function legContactPoint(
  skeleton: Skeleton,
  support: SupportMode | undefined
): Point | null {
  if (support === 'hands-feet') return skeleton.leg.tip;
  if (support === 'hands-knees') return skeleton.leg.mid;
  return null;
}

/**
 * Rigid rotation of the leg about the hip that brings the leg contact point
 * down to the height of the hand contact point.
 */
export function legLevelRotation(
  skeleton: Skeleton,
  support: SupportMode | undefined
): { degrees: number; error: number } {
  const contact = legContactPoint(skeleton, support);
  if (!contact) return { degrees: 0, error: 0 };

  const target = skeleton.arm.tip.y;
  const dx = contact.x - skeleton.pelvis.x;
  const dy = contact.y - skeleton.pelvis.y;
  const radius = Math.hypot(dx, dy);
  if (radius < 0.001) return { degrees: 0, error: Math.abs(target - contact.y) };

  const phi = Math.atan2(dy, dx);
  const needed = target - skeleton.pelvis.y;

  if (Math.abs(needed) > radius) {
    // Out of reach — pick the rotation that gets closest.
    const extreme = needed > 0 ? Math.PI / 2 : -Math.PI / 2;
    const y = skeleton.pelvis.y + radius * Math.sin(extreme + phi);
    return { degrees: (extreme * 180) / Math.PI, error: Math.abs(y - target) };
  }

  const a = Math.asin(needed / radius) - phi;
  const b = Math.PI - Math.asin(needed / radius) - phi;
  const candidates = [a, b];
  let best = a;
  let bestError = Infinity;
  let bestAbs = Infinity;

  for (const raw of candidates) {
    let deg = (raw * 180) / Math.PI;
    while (deg > 180) deg -= 360;
    while (deg < -180) deg += 360;
    const rad = (deg * Math.PI) / 180;
    const y = skeleton.pelvis.y + radius * Math.sin(rad + phi);
    const error = Math.abs(y - target);
    const abs = Math.abs(deg);
    if (error < bestError - 1e-6 || (Math.abs(error - bestError) < 1e-6 && abs < bestAbs)) {
      bestError = error;
      bestAbs = abs;
      best = rad;
    }
  }
  return { degrees: (best * 180) / Math.PI, error: bestError };
}

/**
 * Searches for the torso axis that needs the smallest leg correction to level
 * the support contacts, so prone poses read as flat planks.
 */
export function solveTorsoAxis(
  keyframes: AnimationKeyframe[],
  support: SupportMode | undefined
): number {
  let bestAxis = 0;
  let bestCost = Infinity;

  for (let axis = 0; axis <= 120; axis += 2) {
    let cost = 0;
    for (const keyframe of keyframes) {
      const skeleton = buildSideSkeleton(keyframe, axis);
      const { degrees, error } = legLevelRotation(skeleton, support);
      cost += Math.abs(degrees) + error * 200;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestAxis = axis;
    }
  }
  return bestAxis;
}

/**
 * Seats a skeleton on the floor line according to its support mode.
 */
export function seatSkeleton(
  skeleton: Skeleton,
  support: SupportMode | undefined,
  floorY: number
): Skeleton {
  if (support === 'hands-feet' || support === 'hands-knees') {
    const { degrees } = legLevelRotation(skeleton, support);
    const leveled = rotateLeg(skeleton, degrees);
    const contact = legContactPoint(leveled, support) as Point;
    const ground = Math.max(contact.y, skeleton.arm.tip.y);
    return translateSkeleton(leveled, floorY - ground);
  }
  if (support === 'feet') {
    return translateSkeleton(skeleton, floorY - lowestLegPoint(skeleton));
  }
  if (support === 'hang') {
    // The hands grip the bar overhead; the body dangles below it.
    return translateSkeleton(skeleton, BAR_Y - skeleton.arm.tip.y);
  }
  return translateSkeleton(skeleton, floorY - lowestPoint(skeleton));
}

export const VIEW_W = 230;
export const VIEW_H = 250;
export const VIEW_X = -115;
export const VIEW_Y = -170;
export const FLOOR_Y = 52;
/** Height of the bar for hanging exercises. */
export const BAR_Y = VIEW_Y + 34;
