import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '../theme';

import type { SessionPhase } from '../lib/session';

export type { SessionPhase };

const PHASES: { key: SessionPhase; label: string }[] = [
  { key: 'warmup', label: 'WARM-UP' },
  { key: 'main', label: 'MAIN SETS' },
  { key: 'cooldown', label: 'COOL-DOWN' },
  { key: 'summary', label: 'SUMMARY' },
];

export interface PhaseProgressBarProps {
  phase: SessionPhase;
  /** 0–1 completion of the warm-up block. */
  warmupProgress: number;
  /** 0–1 completion of the main set block. */
  mainProgress: number;
  /** 0–1 completion of the cool-down checklist. */
  cooldownProgress: number;
}

/**
 * The four-phase progress bar shown across the top of the session player.
 *
 * The active phase is highlighted, and completed phases stay filled so the
 * athlete always knows how far through the session they are.
 */
export function PhaseProgressBar({
  phase,
  warmupProgress,
  mainProgress,
  cooldownProgress,
}: PhaseProgressBarProps) {
  const activeIndex = PHASES.findIndex((entry) => entry.key === phase);

  const fillFor = (index: number): number => {
    if (index < activeIndex) return 1;
    if (index > activeIndex) return 0;
    if (phase === 'warmup') return warmupProgress;
    if (phase === 'main') return mainProgress;
    if (phase === 'cooldown') return cooldownProgress;
    return 1;
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.barRow}>
        {PHASES.map((entry, index) => {
          const fill = fillFor(index);
          const active = entry.key === phase;
          return (
            <View key={entry.key} style={styles.segment}>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.round(fill * 100)}%`,
                      backgroundColor: active ? colors.accent : colors.info,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.label,
                  active && styles.labelActive,
                  index < activeIndex && styles.labelDone,
                ]}
                numberOfLines={1}
              >
                {entry.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  barRow: {
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    flex: 1,
    gap: 5,
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.cardAlt,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  label: {
    color: colors.textFaint,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  labelActive: {
    color: colors.accent,
  },
  labelDone: {
    color: colors.info,
  },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    backgroundColor: colors.cardAlt,
  },
});
