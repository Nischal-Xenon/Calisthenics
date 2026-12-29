import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import {
  AnimationKeyframe,
  ExerciseAnimation,
  JointName,
  MistakeAnimation,
} from '../data/exercises';

export interface ExerciseMannequinProps {
  animation: ExerciseAnimation;
  /** When set, the matching mistake animation overrides joint angles and glows red. */
  activeMistakeId?: string | null;
  width?: number;
  height?: number;
  /** Renders a single static frame (used for list thumbnails). */
  frozen?: boolean;
}

export const MANNEQUIN_COLORS = {
  background: '#0B0F17',
  body: '#7C8AA5',
  bodyLight: '#AAB7CD',
  accent: '#22C55E',
  danger: '#EF4444',
  prop: '#232D40',
  propLine: '#3A4761',
  ground: '#2A3448',
};

/**
 * Angle conventions used by the renderer.
 *
 * SIDE view (sagittal plane, person faces +x):
 *   0° = up, 90° = forward, 180° = down, 270° = backward.
 *   `torsoAxis` = direction from pelvis to chest.
 *   thigh  = torsoAxis + hip
 *   shin   = thigh + (180 - knee)
 *   upperArm = torsoAxis + 180 + shoulder
 *   forearm  = upperArm - (180 - elbow)
 *
 * FRONT view (frontal plane):
 *   0° = down, 90° = to the right, 180° = up.
 *   upperArm = shoulder, forearm = upperArm + (180 - elbow),
 *   thigh = 180 - hip.
 */
export interface BodyProfile {
  /** Direction from pelvis to chest in the side-view convention. */
  torsoAxis: number;
  /** Mirrored drawing for the front view (draws both limbs). */
  symmetrical: boolean;
}

const DEFAULT_PROFILE: BodyProfile = { torsoAxis: 0, symmetrical: false };

/**
 * Static posture per exercise. Joint articulation still comes entirely from
 * `animation.keyframes`; this table only fixes the torso orientation so the
 * silhouette reads correctly (standing, prone, supine, hanging...).
 */
export const BODY_PROFILES: Record<string, BodyProfile> = {
  wrist_01_gentle_circles: { torsoAxis: 0, symmetrical: true },
  wrist_02_quadruped_rocks: { torsoAxis: 90, symmetrical: false },
  wrist_03_scapular_pushup: { torsoAxis: 90, symmetrical: false },
  push_01_wall_pushup: { torsoAxis: 0, symmetrical: false },
  push_02_incline_pushup: { torsoAxis: 50, symmetrical: false },
  push_03_knee_pushup: { torsoAxis: 60, symmetrical: false },
  push_04_half_pushup: { torsoAxis: 90, symmetrical: false },
  push_05_full_pushup: { torsoAxis: 90, symmetrical: false },
  pull_01_band_pull_apart: { torsoAxis: 0, symmetrical: true },
  pull_02_wall_slide: { torsoAxis: 0, symmetrical: true },
  pull_03_incline_row: { torsoAxis: 70, symmetrical: false },
  pull_04_dead_hang: { torsoAxis: 0, symmetrical: false },
  pull_05_scapular_pull: { torsoAxis: 0, symmetrical: false },
  core_01_dead_bug: { torsoAxis: 270, symmetrical: false },
  core_02_forearm_plank: { torsoAxis: 90, symmetrical: false },
  core_03_side_plank: { torsoAxis: 0, symmetrical: true },
  core_04_hollow_body_tuck: { torsoAxis: 270, symmetrical: false },
  legs_01_glute_bridge: { torsoAxis: 270, symmetrical: false },
  legs_02_assisted_squat: { torsoAxis: 0, symmetrical: false },
  legs_03_bodyweight_squat: { torsoAxis: 0, symmetrical: false },
  legs_04_tibialis_raise: { torsoAxis: 0, symmetrical: false },
  legs_05_split_squat: { torsoAxis: 0, symmetrical: false },
};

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

interface Point {
  x: number;
  y: number;
}

/** Side-view vector: 0° = up, 90° = forward (+x), 180° = down. */
function sideVec(angleDeg: number, length: number): Point {
  const rad = (normalizeAngle(angleDeg) * Math.PI) / 180;
  return { x: Math.sin(rad) * length, y: -Math.cos(rad) * length };
}

/** Front-view vector: 0° = down, 90° = right, 180° = up. */
function frontVec(angleDeg: number, length: number): Point {
  const rad = (normalizeAngle(angleDeg) * Math.PI) / 180;
  return { x: Math.sin(rad) * length, y: Math.cos(rad) * length };
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function mirror(p: Point): Point {
  return { x: -p.x, y: p.y };
}

const TORSO_LEN = 44;
const UPPER_ARM = 29;
const FOREARM = 26;
const HAND = 9;
const THIGH = 37;
const SHIN = 35;
const FOOT = 12;
const HEAD_R = 10;

interface Chain {
  root: Point;
  mid: Point;
  end: Point;
  tip: Point;
}

interface Skeleton {
  head: Point;
  neck: Point;
  chest: Point;
  pelvis: Point;
  lowerBack: Point;
  arm: Chain;
  leg: Chain;
}

function buildSideSkeleton(angles: JointAngles, torsoAxis: number): Skeleton {
  const pelvis: Point = { x: 0, y: 0 };
  const chest = add(pelvis, sideVec(torsoAxis, TORSO_LEN));
  const neck = add(chest, sideVec(torsoAxis, 8));
  const head = add(neck, sideVec(torsoAxis, HEAD_R + 2));
  const lowerBack = add(pelvis, sideVec(torsoAxis, TORSO_LEN * 0.55));

  const upperArmAngle = torsoAxis + 180 + angles.shoulder;
  const elbowBend = 180 - angles.elbow;
  const foreArmAngle = upperArmAngle - elbowBend;
  const shoulder = chest;
  const elbow = add(shoulder, sideVec(upperArmAngle, UPPER_ARM));
  const wrist = add(elbow, sideVec(foreArmAngle, FOREARM));
  const hand = add(wrist, sideVec(foreArmAngle + (angles.wrist - 90), HAND));

  const thighAngle = torsoAxis + angles.hip;
  const shinAngle = thighAngle + (180 - angles.knee);
  const knee = add(pelvis, sideVec(thighAngle, THIGH));
  const ankle = add(knee, sideVec(shinAngle, SHIN));
  const foot = add(ankle, sideVec(shinAngle + 90, FOOT));

  return {
    head,
    neck,
    chest,
    pelvis,
    lowerBack,
    arm: { root: shoulder, mid: elbow, end: wrist, tip: hand },
    leg: { root: pelvis, mid: knee, end: ankle, tip: foot },
  };
}

function buildFrontSkeleton(angles: JointAngles): Skeleton {
  const pelvis: Point = { x: 0, y: 0 };
  const chest = add(pelvis, frontVec(180, TORSO_LEN));
  const neck = add(chest, frontVec(180, 8));
  const head = add(neck, frontVec(180, HEAD_R + 2));
  const lowerBack = add(pelvis, frontVec(180, TORSO_LEN * 0.55));

  const shoulder = add(chest, frontVec(180, 0));
  const upperArmAngle = angles.shoulder;
  const elbowBend = 180 - angles.elbow;
  const foreArmAngle = upperArmAngle + elbowBend;
  const elbow = add(shoulder, frontVec(upperArmAngle, UPPER_ARM));
  const wrist = add(elbow, frontVec(foreArmAngle, FOREARM));
  const hand = add(wrist, frontVec(foreArmAngle + (angles.wrist - 90), HAND));

  const thighAngle = 180 - angles.hip;
  const shinAngle = thighAngle - (180 - angles.knee);
  const knee = add(pelvis, frontVec(thighAngle, THIGH));
  const ankle = add(knee, frontVec(shinAngle, SHIN));
  const foot = add(ankle, frontVec(shinAngle + 90, FOOT));

  return {
    head,
    neck,
    chest,
    pelvis,
    lowerBack,
    arm: { root: shoulder, mid: elbow, end: wrist, tip: hand },
    leg: { root: pelvis, mid: knee, end: ankle, tip: foot },
  };
}

function jointPoint(skeleton: Skeleton, joint: JointName): Point | null {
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

function Capsule({
  from,
  to,
  width,
  color,
}: {
  from: Point;
  to: Point;
  width: number;
  color: string;
}) {
  return (
    <Line
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}

export function ExerciseMannequin({
  animation,
  activeMistakeId = null,
  width = 240,
  height = 260,
  frozen = false,
}: ExerciseMannequinProps) {
  const [time, setTime] = useState(0);
  const frameRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const cycleMs = Math.max(400, animation.cycle_ms);

  useEffect(() => {
    if (frozen) return;
    startRef.current = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startRef.current) % cycleMs;
      setTime(elapsed / cycleMs);
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [cycleMs, frozen]);

  const mistake = useMemo(
    () => animation.mistake_animations.find((m) => m.mistake_id === activeMistakeId),
    [animation, activeMistakeId]
  );

  const angles = useMemo(() => {
    const sampled = sampleKeyframes(animation.keyframes, time);
    return applyMistake(sampled, mistake);
  }, [animation, time, mistake]);

  const profile = useMemo<BodyProfile>(
    () => BODY_PROFILES[animation.prop] ?? DEFAULT_PROFILE,
    [animation.prop]
  );

  const isFront = animation.view === 'front';

  const skeleton = useMemo(() => {
    if (isFront) return buildFrontSkeleton(angles);
    return buildSideSkeleton(angles, profile.torsoAxis);
  }, [angles, isFront, profile.torsoAxis]);

  const mirrored = useMemo(
    () => ({
      arm: {
        root: mirror(skeleton.arm.root),
        mid: mirror(skeleton.arm.mid),
        end: mirror(skeleton.arm.end),
        tip: mirror(skeleton.arm.tip),
      },
      leg: {
        root: mirror(skeleton.leg.root),
        mid: mirror(skeleton.leg.mid),
        end: mirror(skeleton.leg.end),
        tip: mirror(skeleton.leg.tip),
      },
    }),
    [skeleton]
  );

  // Prop anchoring: floor sits under the lowest contact point, wall next to the
  // hands, box under the hands, bar above the hands.
  const anchor = useMemo(() => {
    const contactY = Math.max(skeleton.leg.tip.y, skeleton.leg.end.y, skeleton.arm.tip.y);
    const handX = skeleton.arm.tip.x;
    const handY = skeleton.arm.tip.y;
    switch (animation.prop) {
      case 'floor':
        return { floorY: contactY, wallX: null as number | null, boxY: null, barY: null };
      case 'wall':
        return { floorY: contactY, wallX: Math.max(handX + 4, 62), boxY: null, barY: null };
      case 'box':
        return { floorY: contactY, wallX: null, boxY: handY - 2, barY: null };
      case 'bar':
        return {
          floorY: contactY,
          wallX: null,
          boxY: null,
          barY: Math.min(handY - 2, -70),
        };
      default:
        return { floorY: contactY, wallX: null, boxY: null, barY: null };
    }
  }, [skeleton, animation.prop]);

  const highlighted: JointName[] = mistake
    ? mistake.highlight_joints
    : animation.highlight_joints ?? [];

  const renderGlow = (joint: JointName, index: number) => {
    const point = jointPoint(skeleton, joint);
    if (!point) return null;
    const isMistake = mistake?.highlight_joints.includes(joint);
    const color = isMistake ? MANNEQUIN_COLORS.danger : MANNEQUIN_COLORS.accent;
    return (
      <G key={`${joint}-${index}`}>
        <Circle cx={point.x} cy={point.y} r={12} fill={color} opacity={isMistake ? 0.24 : 0.13} />
        <Circle cx={point.x} cy={point.y} r={6} fill={color} opacity={isMistake ? 0.45 : 0.22} />
      </G>
    );
  };

  const renderProp = () => {
    switch (animation.prop) {
      case 'floor':
        return (
          <G>
            <Line
              x1={-115}
              y1={anchor.floorY}
              x2={115}
              y2={anchor.floorY}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={3}
            />
            <Line
              x1={-115}
              y1={anchor.floorY + 7}
              x2={115}
              y2={anchor.floorY + 7}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={1}
            />
          </G>
        );
      case 'wall':
        return (
          <G>
            <Rect
              x={(anchor.wallX ?? 62) - 8}
              y={-170}
              width={10}
              height={170 - anchor.floorY + 170}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Line
              x1={anchor.wallX ?? 62}
              y1={-170}
              x2={anchor.wallX ?? 62}
              y2={anchor.floorY}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={2}
            />
          </G>
        );
      case 'box':
        return (
          <G>
            <Rect
              x={skeleton.arm.tip.x - 34}
              y={anchor.boxY ?? 0}
              width={68}
              height={Math.max(10, (anchor.floorY ?? 0) - (anchor.boxY ?? 0))}
              rx={4}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Rect
              x={skeleton.arm.tip.x - 34}
              y={anchor.boxY ?? 0}
              width={68}
              height={Math.max(10, (anchor.floorY ?? 0) - (anchor.boxY ?? 0))}
              rx={4}
              fill="none"
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={2}
            />
          </G>
        );
      case 'bar':
        return (
          <G>
            <Line
              x1={-112}
              y1={anchor.barY ?? -70}
              x2={112}
              y2={anchor.barY ?? -70}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={5}
            />
            <Line
              x1={-112}
              y1={(anchor.barY ?? -70) - 60}
              x2={-112}
              y2={anchor.barY ?? -70}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={3}
            />
            <Line
              x1={112}
              y1={(anchor.barY ?? -70) - 60}
              x2={112}
              y2={anchor.barY ?? -70}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={3}
            />
          </G>
        );
      default:
        return null;
    }
  };

  const renderChain = (chain: Chain, isArm: boolean) => (
    <G>
      <Capsule
        from={chain.root}
        to={chain.mid}
        width={isArm ? 11 : 13}
        color={MANNEQUIN_COLORS.body}
      />
      <Capsule
        from={chain.mid}
        to={chain.end}
        width={isArm ? 9 : 11}
        color={MANNEQUIN_COLORS.body}
      />
      <Capsule
        from={chain.end}
        to={chain.tip}
        width={isArm ? 6 : 7}
        color={isArm ? MANNEQUIN_COLORS.accent : MANNEQUIN_COLORS.bodyLight}
      />
    </G>
  );

  return (
    <View style={[styles.wrapper, { width, height }]}>
      <Svg width={width} height={height} viewBox="-115 -170 230 250">
        <Defs>
          <LinearGradient id="mannequinBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#151D2C" />
            <Stop offset="1" stopColor="#0B0F17" />
          </LinearGradient>
        </Defs>
        <Rect x={-115} y={-170} width={230} height={250} fill="url(#mannequinBg)" rx={14} />

        {renderProp()}

        <G>
          {/* Legs */}
          {renderChain(skeleton.leg, false)}
          {isFront && profile.symmetrical && renderChain(mirrored.leg, false)}

          {/* Torso */}
          <Capsule
            from={skeleton.pelvis}
            to={skeleton.chest}
            width={20}
            color={MANNEQUIN_COLORS.body}
          />
          <Capsule
            from={skeleton.chest}
            to={skeleton.neck}
            width={8}
            color={MANNEQUIN_COLORS.bodyLight}
          />
          <Circle cx={skeleton.head.x} cy={skeleton.head.y} r={HEAD_R} fill={MANNEQUIN_COLORS.bodyLight} />

          {/* Arms */}
          {renderChain(skeleton.arm, true)}
          {isFront && profile.symmetrical && renderChain(mirrored.arm, true)}

          {/* Joint markers */}
          <Circle cx={skeleton.arm.root.x} cy={skeleton.arm.root.y} r={3} fill={MANNEQUIN_COLORS.bodyLight} />
          <Circle cx={skeleton.arm.mid.x} cy={skeleton.arm.mid.y} r={2.6} fill={MANNEQUIN_COLORS.bodyLight} />
          <Circle cx={skeleton.leg.root.x} cy={skeleton.leg.root.y} r={3} fill={MANNEQUIN_COLORS.bodyLight} />

          {highlighted.map(renderGlow)}
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: MANNEQUIN_COLORS.background,
  },
});
