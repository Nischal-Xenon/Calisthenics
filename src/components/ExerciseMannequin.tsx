import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ExerciseAnimation, JointName } from '../data/exercises';
import {
  BODY_PROFILES,
  Chain,
  DEFAULT_PROFILE,
  FLOOR_Y,
  JointAngles,
  Point,
  Skeleton,
  SupportMode,
  VIEW_H,
  VIEW_W,
  VIEW_X,
  VIEW_Y,
  applyMistake,
  buildFrontSkeleton,
  buildSideSkeleton,
  jointPoint,
  lowestPoint,
  mirrorChain,
  rotateSkeleton,
  sampleKeyframes,
  seatSkeleton,
  translateSkeleton,
} from '../lib/mannequin';

export {
  BODY_PROFILES,
  DEFAULT_PROFILE,
  FLOOR_Y,
  JointAngles,
  SEGMENT_LENGTHS,
  applyMistake,
  buildFrontSkeleton,
  buildSideSkeleton,
  jointPoint,
  lerp,
  levelSupportAngle,
  lowestPoint,
  mirrorChain,
  normalizeAngle,
  rotateSkeleton,
  sampleKeyframes,
  seatSkeleton,
  sideVec,
  frontVec,
  supportPoints,
  translateSkeleton,
} from '../lib/mannequin';
export type { BodyProfile, Chain, Point, Skeleton, SupportMode } from '../lib/mannequin';

export interface ExerciseMannequinProps {
  animation: ExerciseAnimation;
  /** Exercise id — selects the static posture profile from BODY_PROFILES. */
  exerciseId?: string;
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
};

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
  exerciseId,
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

  const profile = useMemo(
    () => (exerciseId ? BODY_PROFILES[exerciseId] ?? DEFAULT_PROFILE : DEFAULT_PROFILE),
    [exerciseId]
  );

  const isFront = animation.view === 'front';

  const skeleton = useMemo(() => {
    const base = isFront
      ? buildFrontSkeleton(angles, profile.frontShoulderOffset ?? 0)
      : buildSideSkeleton(angles, profile.torsoAxis);
    const support: SupportMode = isFront ? 'auto' : profile.support ?? 'auto';
    return seatSkeleton(base, support, FLOOR_Y);
  }, [angles, isFront, profile]);

  const mirroredArm = useMemo(() => mirrorChain(skeleton.arm), [skeleton]);
  const mirroredLeg = useMemo(() => mirrorChain(skeleton.leg), [skeleton]);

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
              x1={VIEW_X}
              y1={FLOOR_Y}
              x2={VIEW_X + VIEW_W}
              y2={FLOOR_Y}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={3}
            />
            <Line
              x1={VIEW_X}
              y1={FLOOR_Y + 7}
              x2={VIEW_X + VIEW_W}
              y2={FLOOR_Y + 7}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={1}
            />
          </G>
        );
      case 'wall': {
        const anchorX =
          profile.propAnchor === 'body' ? skeleton.chest.x + 34 : skeleton.arm.tip.x + 4;
        const wallX = Math.max(anchorX, 78);
        return (
          <G>
            <Rect
              x={wallX - 7}
              y={VIEW_Y}
              width={9}
              height={FLOOR_Y - VIEW_Y}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Line
              x1={wallX}
              y1={VIEW_Y}
              x2={wallX}
              y2={FLOOR_Y}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={2}
            />
          </G>
        );
      }
      case 'box': {
        const top = skeleton.arm.tip.y - 4;
        const height = Math.max(14, FLOOR_Y - top);
        const centerX = skeleton.arm.tip.x;
        return (
          <G>
            <Rect
              x={centerX - 32}
              y={top}
              width={64}
              height={height}
              rx={4}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Rect
              x={centerX - 32}
              y={top}
              width={64}
              height={height}
              rx={4}
              fill="none"
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={2}
            />
          </G>
        );
      }
      case 'bar': {
        const barY = Math.min(skeleton.arm.tip.y - 3, VIEW_Y + 34);
        return (
          <G>
            <Line
              x1={VIEW_X}
              y1={barY}
              x2={VIEW_X + VIEW_W}
              y2={barY}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={5}
            />
            <Line
              x1={VIEW_X + 8}
              y1={VIEW_Y}
              x2={VIEW_X + 8}
              y2={barY}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={3}
            />
            <Line
              x1={VIEW_X + VIEW_W - 8}
              y1={VIEW_Y}
              x2={VIEW_X + VIEW_W - 8}
              y2={barY}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={3}
            />
          </G>
        );
      }
      default:
        return null;
    }
  };

  const renderChain = (chain: Chain, isArm: boolean) => (
    <G>
      <Capsule from={chain.root} to={chain.mid} width={isArm ? 11 : 13} color={MANNEQUIN_COLORS.body} />
      <Capsule from={chain.mid} to={chain.end} width={isArm ? 9 : 11} color={MANNEQUIN_COLORS.body} />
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
      <Svg width={width} height={height} viewBox={`${VIEW_X} ${VIEW_Y} ${VIEW_W} ${VIEW_H}`}>
        <Defs>
          <LinearGradient id="mannequinBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#151D2C" />
            <Stop offset="1" stopColor="#0B0F17" />
          </LinearGradient>
        </Defs>
        <Rect
          x={VIEW_X}
          y={VIEW_Y}
          width={VIEW_W}
          height={VIEW_H}
          fill="url(#mannequinBg)"
          rx={14}
        />

        {renderProp()}

        <G>
          {renderChain(skeleton.leg, false)}
          {isFront && profile.symmetrical && renderChain(mirroredLeg, false)}

          <Capsule from={skeleton.pelvis} to={skeleton.chest} width={20} color={MANNEQUIN_COLORS.body} />
          <Capsule from={skeleton.chest} to={skeleton.neck} width={8} color={MANNEQUIN_COLORS.bodyLight} />
          <Circle
            cx={skeleton.head.x}
            cy={skeleton.head.y}
            r={10}
            fill={MANNEQUIN_COLORS.bodyLight}
          />

          {renderChain(skeleton.arm, true)}
          {isFront && profile.symmetrical && renderChain(mirroredArm, true)}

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
