import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Polygon,
  Stop,
} from 'react-native-svg';

import { BadgeDefinition, getBadgeStyle } from '../lib/badges';

export interface ExerciseBadgeProps {
  badge: BadgeDefinition;
  size?: number;
  /** Locked badges render as dimmed silhouettes. */
  locked?: boolean;
  /** Shows the grade letter in the centre of the medal. */
  showGrade?: boolean;
}

const HEX_RADIUS_RATIO = 0.46;
const VIEW = 100;

/**
 * Builds a six-sided shield path, slightly taller than it is wide so it reads
 * as a medal rather than a plain hexagon.
 */
function shieldPath(cx: number, cy: number, r: number): string {
  const points: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r * 1.1;
    points.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

/**
 * A collectible exercise badge. Everything is derived from the exercise itself,
 * so there are no image assets to manage.
 */
export function ExerciseBadge({
  badge,
  size = 84,
  locked = false,
  showGrade = true,
}: ExerciseBadgeProps) {
  const style = getBadgeStyle(badge.tier);
  const gradientId = `badgeGrad_${badge.badgeId}`;
  const rimId = `badgeRim_${badge.badgeId}`;

  const geometry = useMemo(() => {
    const cx = VIEW / 2;
    const cy = VIEW / 2;
    const r = VIEW * HEX_RADIUS_RATIO;
    return {
      cx,
      cy,
      r,
      inner: r * 0.78,
      shield: shieldPath(cx, cy, r),
      innerShield: shieldPath(cx, cy, r * 0.8),
    };
  }, [badge.badgeId]);

  const opacity = locked ? 0.28 : 1;

  return (
    <View style={[styles.wrapper, { width: size, height: size * 1.18 }]}>
      <Svg width={size} height={size * 1.18} viewBox={`0 0 ${VIEW} ${VIEW * 1.18}`}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={style.primary} stopOpacity={locked ? 0.4 : 1} />
            <Stop offset="1" stopColor={style.secondary} stopOpacity={locked ? 0.5 : 1} />
          </LinearGradient>
          <LinearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={style.rim} stopOpacity={locked ? 0.4 : 1} />
            <Stop offset="1" stopColor={style.primary} stopOpacity={locked ? 0.4 : 1} />
          </LinearGradient>
        </Defs>

        {/* Outer rim */}
        <Polygon
          points={geometry.shield.replace(/^M/, '').replace(/Z$/, '')}
          fill={`url(#${rimId})`}
          opacity={opacity}
        />

        {/* Inner face */}
        <Polygon
          points={geometry.innerShield.replace(/^M/, '').replace(/Z$/, '')}
          fill={`url(#${gradientId})`}
          opacity={opacity}
        />

        {/* Chevron mark, seeded deterministically from the badge hash */}
        <G opacity={locked ? 0.35 : 0.85}>
          <Path
            d={`M${geometry.cx - 12} ${geometry.cy + 6} L${geometry.cx} ${geometry.cy - 10} L${
              geometry.cx + 12
            } ${geometry.cy + 6}`}
            stroke={style.rim}
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </G>

        {/* Laurel ticks */}
        <Circle
          cx={geometry.cx}
          cy={geometry.cy + 18}
          r={3.2}
          fill={style.rim}
          opacity={locked ? 0.3 : 0.9}
        />

      </Svg>

      {showGrade ? (
        <View style={styles.gradeBadge} pointerEvents="none">
          <Text
            style={[
              styles.gradeText,
              {
                color: locked ? '#5C6980' : style.rim,
                fontSize: Math.max(9, size * 0.16),
              },
            ]}
          >
            {badge.grade}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeBadge: {
    position: 'absolute',
    bottom: 2,
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: '#0B0F17',
    borderWidth: 1,
    borderColor: '#232E42',
  },
  gradeText: {
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
