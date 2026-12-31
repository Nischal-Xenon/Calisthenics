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

export function subtractPoints(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scalePoint(p: Point, factor: number): Point {
  return { x: p.x * factor, y: p.y * factor };
}

export function normalize(p: Point): Point {
  const length = Math.hypot(p.x, p.y);
  if (length < 0.0001) return { x: 0, y: 0 };
  return { x: p.x / length, y: p.y / length };
}

export const SEGMENT_LENGTHS = {
  torso: 55,
  upperArm: 36,
  forearm: 33,
  hand: 11,
  thigh: 46,
  shin: 44,
  foot: 15,
  head: 13,
};

/** Uniform scale applied to the original 1x skeleton to enlarge the figure. */
export const MANNEQUIN_SCALE = 1.25;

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
  return buildSideSkeletonAt(angles, torsoAxis, { x: 0, y: 0 });
}

/**
 * Same as `buildSideSkeleton` but rooted at an arbitrary pelvis position, so
 * the figure can be seated on a fixed ground contact (planted feet).
 */
export function buildSideSkeletonAt(
  angles: JointAngles,
  torsoAxis: number,
  origin: Point
): Skeleton {
  const { torso, upperArm, forearm, hand, thigh, shin, foot, head } = SEGMENT_LENGTHS;
  const pelvis: Point = { x: origin.x, y: origin.y };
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

/**
 * Builds a rigid rear leg for split squats: the back leg reaches back and
 * down with the heel raised and the toes touching the floor behind the body.
 */
export function buildRearLeg(skeleton: Skeleton, rearFootX: number): Chain {
  const toe: Point = { x: rearFootX + 7, y: FLOOR_Y };
  const ankle: Point = { x: rearFootX, y: FLOOR_Y - 13 };
  const drop = Math.max(18, ankle.y - skeleton.pelvis.y);
  const knee: Point = {
    x: skeleton.pelvis.x - (skeleton.pelvis.x - ankle.x) * 0.45,
    y: skeleton.pelvis.y + drop * 0.6,
  };
  return {
    root: skeleton.pelvis,
    mid: knee,
    end: ankle,
    tip: toe,
  };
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
  propAnchor?: 'hand' | 'body' | 'behind' | 'foot';
  /** Which side of the figure the prop lives on. */
  propPlacement?: 'front' | 'behind';
  /**
   * Keeps the feet flat and planted on the floor line while the hips travel
   * backwards (squat-style movements).
   */
  plantFeet?: boolean;
  /**
   * Draws a second, rear leg that reaches backwards with the foot planted
   * (split squat).
   */
  rearLeg?: boolean;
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
  push_01_wall_pushup: {
    torsoAxis: 0,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'hand',
    propPlacement: 'front',
  },
  push_02_incline_pushup: {
    torsoAxis: 45,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'hand',
    propPlacement: 'front',
  },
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
  pull_02_wall_slide: {
    torsoAxis: 0,
    symmetrical: true,
    support: 'feet',
    propAnchor: 'body',
    propPlacement: 'behind',
  },
  pull_03_incline_row: {
    torsoAxis: 40,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'hand',
    propPlacement: 'front',
  },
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
  legs_02_assisted_squat: {
    torsoAxis: 0,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'behind',
    propPlacement: 'behind',
    plantFeet: true,
  },
  legs_03_bodyweight_squat: {
    torsoAxis: 0,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'behind',
    propPlacement: 'front',
    plantFeet: true,
  },
  legs_04_tibialis_raise: {
    torsoAxis: 0,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'foot',
    propPlacement: 'front',
  },
  legs_05_split_squat: {
    torsoAxis: 0,
    symmetrical: false,
    support: 'feet',
    propAnchor: 'behind',
    propPlacement: 'front',
    plantFeet: true,
    rearLeg: true,
  },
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
 * Maximum forward lean of the shin in a squat-style pose. The shin tips
 * forward as the knees bend so the knees travel over the toes.
 */
export const SHIN_LEAN_MAX = 30;

/** Share of the knee flexion that is taken by the shin leaning forward. */
const SHIN_LEAN_SHARE = 0.25;

/**
 * Rotates a unit vector by `degrees` in screen space (y grows downwards, so a
 * positive angle turns clockwise on screen).
 */
export function rotateVec(v: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos };
}

function clampDegrees(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Builds a squat-style pose with the ankle locked to a fixed world anchor so
 * the feet stay planted on the floor while the hips travel backwards.
 *
 * Angle semantics are identical to the side-view renderer:
 * - `hip` is the interior angle between the torso and the thigh.
 * - `knee` is the interior angle between the thigh and the shin.
 *
 * The chain is solved from the pinned ankle upwards:
 *
 * 1. The shin takes a share of the knee flexion by leaning forward, which
 *    places the knee just ahead of the pinned ankle (knees over toes).
 * 2. The thigh angle follows from the knee angle, because the shin continues
 *    past the knee by `180 - knee` degrees.
 * 3. The torso keeps the interior hip angle against the thigh, so a deep
 *    squat reads as hips back, knees forward and chest up.
 *
 * With `hip = 180` and `knee = 180` the figure is perfectly upright:
 * knee `(0, 8)`, pelvis `(0, -38)`, ankle `(0, 52)`, toe `(15, 52)`.
 */
export function buildPlantedSkeleton(
  angles: JointAngles,
  anchor: Point
): Skeleton {
  const { torso, upperArm, forearm, hand, thigh, shin, foot, head } =
    SEGMENT_LENGTHS;

  const kneeAngle = clampDegrees(angles.knee, 40, 180);
  const hipAngle = clampDegrees(angles.hip, 20, 180);

  // The shin leans forward as the knee bends so the knee tracks over the toes.
  const shinLean = clampDegrees(
    (180 - kneeAngle) * SHIN_LEAN_SHARE,
    0,
    SHIN_LEAN_MAX
  );

  const ankle: Point = { x: anchor.x, y: anchor.y };

  // The knee sits above (and slightly ahead of) the pinned ankle.
  const knee = addPoint(ankle, sideVec(shinLean, shin));

  // The shin continues past the knee by `180 - knee` degrees, so the thigh
  // (pelvis -> knee) points at `shinLean + knee`.
  const thighAngle = shinLean + kneeAngle;
  const pelvis = addPoint(knee, sideVec(thighAngle + 180, thigh));

  // The torso keeps the interior hip angle against the thigh.
  const torsoAxis = clampDegrees(thighAngle - hipAngle, -30, 80);
  const chest = addPoint(pelvis, sideVec(torsoAxis, torso));
  const neck = addPoint(chest, sideVec(torsoAxis, 8));
  const headPoint = addPoint(neck, sideVec(torsoAxis, head + 2));
  const lowerBack = addPoint(pelvis, sideVec(torsoAxis, torso * 0.55));

  // Arm angles are relative to the torso axis.
  const upperArmAngle = torsoAxis + 180 + angles.shoulder;
  const elbowBend = 180 - angles.elbow;
  const foreArmAngle = upperArmAngle - elbowBend;
  const elbow = addPoint(chest, sideVec(upperArmAngle, upperArm));
  const wrist = addPoint(elbow, sideVec(foreArmAngle, forearm));
  const handPoint = addPoint(
    wrist,
    sideVec(foreArmAngle + (angles.wrist - 90), hand)
  );

  // The foot stays flat on the floor line, toe pointing forward.
  const toe: Point = { x: ankle.x + foot, y: ankle.y };

  return {
    head: headPoint,
    neck,
    chest,
    pelvis,
    lowerBack,
    arm: { root: chest, mid: elbow, end: wrist, tip: handPoint },
    leg: { root: pelvis, mid: knee, end: ankle, tip: toe },
  };
}

/**
 * The world position of the ankle for a fully upright, flat-footed stance.
 * Used as the fixed contact point for planted-foot movements.
 */
export function computePlantAnchor(keyframes: AnimationKeyframe[]): Point {
  return { x: 0, y: FLOOR_Y };
}
/**
 * Builds a seated skeleton for a set of joint angles and a body profile.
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

export const VIEW_W = 250;
export const VIEW_H = 285;
export const VIEW_X = -125;
export const VIEW_Y = -215;
export const FLOOR_Y = 52;
/** Height of the bar for hanging exercises (hands grip the bar overhead). */
export const BAR_Y = FLOOR_Y - 250;

/**
 * Resolves the torso axis for a pose. Planted-foot movements derive it from
 * the joint angles so the shin stays vertical while the hips travel backwards.
 */
export function resolveTorsoAxis(angles: JointAngles, profile: BodyProfile): number {
  return profile.torsoAxis;
}

/**
 * Anchors a set of frames to a common contact point so the feet (or hands)
 * stay planted while the body moves between frames.
 */
export function anchorSkeletons(
  skeletons: Skeleton[],
  mode: 'feet' | 'hands' | null
): Skeleton[] {
  if (!mode || skeletons.length === 0) return skeletons;
  const first = skeletons[0];
  const anchorX = mode === 'feet' ? first.leg.end.x : first.arm.tip.x;
  return skeletons.map((skeleton) => {
    const dx =
      mode === 'feet'
        ? anchorX - skeleton.leg.end.x
        : anchorX - skeleton.arm.tip.x;
    return dx === 0 ? skeleton : translateSkeleton(skeleton, 0, dx);
  });
}

/** Builds a seated skeleton for a set of joint angles and a body profile. */
export function buildSkeletonFor(
  angles: JointAngles,
  profile: BodyProfile,
  isFront: boolean,
  plantAnchor?: Point | null
): Skeleton {
  if (plantAnchor && !isFront) {
    return buildPlantedSkeleton(angles, plantAnchor);
  }
  const base = isFront
    ? buildFrontSkeleton(angles, profile.frontShoulderOffset ?? 0)
    : buildSideSkeleton(angles, resolveTorsoAxis(angles, profile));
  const support: SupportMode = isFront ? 'auto' : profile.support ?? 'auto';
  return seatSkeleton(base, support, FLOOR_Y);
}

/** All joint positions of a skeleton, used for framing the view. */
export function skeletonPoints(skeleton: Skeleton): Point[] {
  return [
    skeleton.head,
    skeleton.neck,
    skeleton.chest,
    skeleton.pelvis,
    skeleton.lowerBack,
    skeleton.arm.root,
    skeleton.arm.mid,
    skeleton.arm.end,
    skeleton.arm.tip,
    skeleton.leg.root,
    skeleton.leg.mid,
    skeleton.leg.end,
    skeleton.leg.tip,
  ];
}

/** Shifts a chain by a fixed offset (used to fake the far-side limbs). */
export function offsetChain(chain: Chain, dx: number, dy = 0): Chain {
  const shift = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  return {
    root: shift(chain.root),
    mid: shift(chain.mid),
    end: shift(chain.end),
    tip: shift(chain.tip),
  };
}

export interface PropGeometry {
  kind: 'floor' | 'wall' | 'box' | 'bar';
  /** Height of the overhead bar (grip height). */
  barY?: number;
  /** Horizontal position of the wall slab. */
  wallX?: number;
  /** True when the wall sits behind the figure (front view). */
  backdrop?: boolean;
  /** Box rectangle (top-left origin). */
  box?: { x: number; y: number; width: number; height: number };
}

/**
 * Places the prop relative to the figure:
 * - `box` sits behind the hips (assisted squat) or under the hands (incline pushup)
 * - `wall` stands on the facing edge, or becomes a backdrop in front view
 * - `bar` is anchored overhead at the hand grip height
 */
export function computePropGeometry(
  kind: 'floor' | 'wall' | 'box' | 'bar',
  skeletons: Skeleton[],
  profile: BodyProfile
): PropGeometry {
  const geometry: PropGeometry = { kind };
  if (skeletons.length === 0) return geometry;

  if (kind === 'box') {
    if (profile.propPlacement === 'behind') {
      // The box sits behind the glutes, its front edge level with the hips.
      const seated = skeletons.reduce((lowest, s) =>
        s.pelvis.y > lowest.pelvis.y ? s : lowest
      );
      const top = seated.pelvis.y + 4;
      const width = 70;
      geometry.box = {
        x: seated.pelvis.x - width - 6,
        y: top,
        width,
        height: Math.max(16, FLOOR_Y - top),
      };
    } else {
      const highest = skeletons.reduce((top, s) =>
        s.arm.tip.y < top.arm.tip.y ? s : top
      );
      const top = highest.arm.tip.y + 6;
      const width = 74;
      geometry.box = {
        x: highest.arm.tip.x - width / 2,
        y: top,
        width,
        height: Math.max(16, FLOOR_Y - top),
      };
    }
    return geometry;
  }

  if (kind === 'wall') {
    if (profile.propPlacement === 'behind') {
      geometry.backdrop = true;
      return geometry;
    }
    const anchor =
      profile.propAnchor === 'foot'
        ? Math.max(...skeletons.map((s) => s.leg.tip.x))
        : profile.propAnchor === 'body'
          ? Math.max(...skeletons.map((s) => s.chest.x)) + 34
          : Math.max(...skeletons.map((s) => s.arm.tip.x));
    geometry.wallX = anchor + 3;
    return geometry;
  }

  if (kind === 'bar') {
    geometry.barY = Math.min(...skeletons.map((s) => s.arm.tip.y));
  }
  return geometry;
}

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Frames the figure (and its prop) so it always fills the canvas, keeping the
 * requested aspect ratio so nothing is distorted.
 */
export function computeViewBox(
  skeletons: Skeleton[],
  geometry: PropGeometry,
  aspect: number,
  padding = 18
): ViewBox {
  // Guard against an empty animation: return a safe default that keeps the
  // requested aspect ratio instead of letting `Math.min()`/`Math.max()` return
  // `Infinity` (which produces an invalid SVG viewBox).
  if (skeletons.length === 0) {
    const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
    const height = 260;
    const width = height * safeAspect;
    return { x: -width / 2, y: FLOOR_Y - height, width, height };
  }

  const xs: number[] = [];
  const ys: number[] = [FLOOR_Y];

  for (const skeleton of skeletons) {
    for (const point of skeletonPoints(skeleton)) {
      xs.push(point.x);
      ys.push(point.y);
    }
  }
  if (geometry.kind === 'wall' && geometry.wallX !== undefined) {
    xs.push(geometry.wallX - 14, geometry.wallX + 14);
  }
  if (geometry.kind === 'bar' && geometry.barY !== undefined) {
    ys.push(geometry.barY);
  }
  if (geometry.box) {
    xs.push(geometry.box.x, geometry.box.x + geometry.box.width);
    ys.push(geometry.box.y, geometry.box.y + geometry.box.height);
  }

  let minX = Math.min(...xs) - padding;
  let maxX = Math.max(...xs) + padding;
  let minY = Math.min(...ys) - padding;
  let maxY = Math.max(...ys) + padding;

  let width = maxX - minX;
  let height = maxY - minY;
  if (width / height < aspect) {
    width = height * aspect;
  } else {
    height = width / aspect;
  }
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  };
}
