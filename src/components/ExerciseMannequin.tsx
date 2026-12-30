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
  PropGeometry,
  Skeleton,
  SupportMode,
  VIEW_H,
  VIEW_W,
  VIEW_X,
  VIEW_Y,
  applyMistake,
  buildFrontSkeleton,
  buildRearLeg,
  buildSkeletonFor,
  buildSideSkeleton,
  computePlantAnchor,
  computePropGeometry,
  computeViewBox,
  jointPoint,
  lowestPoint,
  mirrorChain,
  offsetChain,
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
  lowestPoint,
  mirrorChain,
  normalizeAngle,
  rotateSkeleton,
  sampleKeyframes,
  seatSkeleton,
  sideVec,
  frontVec,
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
  /** Far-side limbs are drawn darker so the figure reads with depth. */
  bodyFar: '#48546A',
  bodyLight: '#AAB7CD',
  accent: '#22C55E',
  danger: '#EF4444',
  prop: '#1D2739',
  propLine: '#3A4761',
  wall: '#18202E',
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

  /**
   * Squat-style movements keep the feet planted, so the ankle is anchored to a
   * fixed world position derived from the animation's own keyframes.
   */
  const plantAnchor = useMemo(
    () =>
      profile.plantFeet && !isFront
        ? computePlantAnchor(animation.keyframes)
        : null,
    [animation.keyframes, profile.plantFeet, isFront]
  );

  const skeleton = useMemo(
    () => buildSkeletonFor(angles, profile, isFront, plantAnchor),
    [angles, profile, isFront, plantAnchor]
  );

  /** Every keyframe is framed so the camera never jitters while animating. */
  const keySkeletons = useMemo(
    () =>
      animation.keyframes.map((keyframe) =>
        buildSkeletonFor(keyframe, profile, isFront, plantAnchor)
      ),
    [animation, profile, isFront, plantAnchor]
  );

  const geometry = useMemo(
    () => computePropGeometry(animation.prop, keySkeletons, profile),
    [animation.prop, keySkeletons, profile]
  );

  const viewBox = useMemo(
    () => computeViewBox(keySkeletons, geometry, width / height),
    [keySkeletons, geometry, width, height]
  );

  const mirroredArm = useMemo(() => mirrorChain(skeleton.arm), [skeleton]);
  const mirroredLeg = useMemo(() => mirrorChain(skeleton.leg), [skeleton]);

  /** Far-side limbs: mirrored in front view, slightly offset in side view. */
  const farArm = useMemo(
    () => (isFront ? mirroredArm : offsetChain(skeleton.arm, -7, 0)),
    [isFront, mirroredArm, skeleton]
  );
  const farLeg = useMemo(() => {
    if (isFront) return mirroredLeg;
    if (profile.rearLeg && plantAnchor) {
      // Split squat: the far leg reaches back with the foot planted behind.
      return buildRearLeg(skeleton, plantAnchor.x - 52);
    }
    return offsetChain(skeleton.leg, -7, 0);
  }, [isFront, mirroredLeg, profile.rearLeg, plantAnchor, skeleton]);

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

  const renderFloor = () => (
    <G>
      <Line
        x1={viewBox.x}
        y1={FLOOR_Y}
        x2={viewBox.x + viewBox.width}
        y2={FLOOR_Y}
        stroke={MANNEQUIN_COLORS.propLine}
        strokeWidth={3}
      />
      <Line
        x1={viewBox.x}
        y1={FLOOR_Y + 8}
        x2={viewBox.x + viewBox.width}
        y2={FLOOR_Y + 8}
        stroke={MANNEQUIN_COLORS.prop}
        strokeWidth={1}
      />
    </G>
  );

  const renderProp = () => {
    switch (geometry.kind) {
      case 'wall': {
        if (geometry.backdrop) {
          // Front view: the wall sits behind the figure and fills the frame.
          return (
            <G>
              <Rect
                x={viewBox.x}
                y={viewBox.y}
                width={viewBox.width}
                height={FLOOR_Y - viewBox.y}
                fill={MANNEQUIN_COLORS.wall}
              />
              <Line
                x1={viewBox.x}
                y1={viewBox.y}
                x2={viewBox.x + viewBox.width}
                y2={viewBox.y}
                stroke={MANNEQUIN_COLORS.propLine}
                strokeWidth={2}
              />
              <Line
                x1={viewBox.x + viewBox.width - 14}
                y1={viewBox.y}
                x2={viewBox.x + viewBox.width - 14}
                y2={FLOOR_Y}
                stroke={MANNEQUIN_COLORS.propLine}
                strokeWidth={2}
                opacity={0.7}
              />
            </G>
          );
        }
        const wallX = geometry.wallX ?? viewBox.x + viewBox.width - 20;
        return (
          <G>
            <Rect
              x={wallX - 6}
              y={viewBox.y}
              width={12}
              height={FLOOR_Y - viewBox.y}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Line
              x1={wallX}
              y1={viewBox.y}
              x2={wallX}
              y2={FLOOR_Y}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={3}
            />
          </G>
        );
      }
      case 'box': {
        const box = geometry.box;
        if (!box) return null;
        return (
          <G>
            <Rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              rx={5}
              fill={MANNEQUIN_COLORS.prop}
            />
            <Rect
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              rx={5}
              fill="none"
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={2.5}
            />
            <Line
              x1={box.x + 6}
              y1={box.y + 7}
              x2={box.x + box.width - 6}
              y2={box.y + 7}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={1.5}
              opacity={0.6}
            />
          </G>
        );
      }
      case 'bar': {
        const barY = geometry.barY ?? viewBox.y + 20;
        const left = viewBox.x + 12;
        const right = viewBox.x + viewBox.width - 12;
        return (
          <G>
            <Line
              x1={viewBox.x}
              y1={barY}
              x2={viewBox.x + viewBox.width}
              y2={barY}
              stroke={MANNEQUIN_COLORS.propLine}
              strokeWidth={6}
              strokeLinecap="round"
            />
            <Line
              x1={left}
              y1={FLOOR_Y}
              x2={left}
              y2={barY}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={4}
            />
            <Line
              x1={right}
              y1={FLOOR_Y}
              x2={right}
              y2={barY}
              stroke={MANNEQUIN_COLORS.prop}
              strokeWidth={4}
            />
          </G>
        );
      }
      case 'floor':
      default:
        return null;
    }
  };

  const renderChain = (chain: Chain, isArm: boolean, isFar = false) => {
    const base = isFar ? MANNEQUIN_COLORS.bodyFar : MANNEQUIN_COLORS.body;
    const tip = isFar
      ? MANNEQUIN_COLORS.bodyFar
      : isArm
        ? MANNEQUIN_COLORS.accent
        : MANNEQUIN_COLORS.bodyLight;
    const scale = isFar ? 0.82 : 1;
    return (
      <G>
        <Capsule
          from={chain.root}
          to={chain.mid}
          width={(isArm ? 12 : 14) * scale}
          color={base}
        />
        <Capsule
          from={chain.mid}
          to={chain.end}
          width={(isArm ? 10 : 12) * scale}
          color={base}
        />
        <Capsule
          from={chain.end}
          to={chain.tip}
          width={(isArm ? 7 : 8) * scale}
          color={tip}
        />
      </G>
    );
  };

  return (
    <View style={[styles.wrapper, { width, height }]}>
      <Svg
        width={width}
        height={height}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      >
        <Defs>
          <LinearGradient id="mannequinBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#151D2C" />
            <Stop offset="1" stopColor="#0B0F17" />
          </LinearGradient>
        </Defs>
        <Rect
          x={viewBox.x}
          y={viewBox.y}
          width={viewBox.width}
          height={viewBox.height}
          fill="url(#mannequinBg)"
          rx={14}
        />

        {renderProp()}
        {renderFloor()}

        <G>
          {renderChain(farLeg, false, true)}

          <Capsule from={skeleton.pelvis} to={skeleton.chest} width={22} color={MANNEQUIN_COLORS.body} />
          <Capsule from={skeleton.chest} to={skeleton.neck} width={9} color={MANNEQUIN_COLORS.bodyLight} />
          <Circle
            cx={skeleton.head.x}
            cy={skeleton.head.y}
            r={12}
            fill={MANNEQUIN_COLORS.bodyLight}
          />

          {renderChain(farArm, true, true)}

          {renderChain(skeleton.leg, false)}
          {renderChain(skeleton.arm, true)}

          <Circle cx={skeleton.arm.root.x} cy={skeleton.arm.root.y} r={3.2} fill={MANNEQUIN_COLORS.bodyLight} />
          <Circle cx={skeleton.arm.mid.x} cy={skeleton.arm.mid.y} r={2.8} fill={MANNEQUIN_COLORS.bodyLight} />
          <Circle cx={skeleton.leg.root.x} cy={skeleton.leg.root.y} r={3.2} fill={MANNEQUIN_COLORS.bodyLight} />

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
