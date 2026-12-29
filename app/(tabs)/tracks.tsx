import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, ChevronRight, Link2 } from 'lucide-react-native';

import { Badge, Card, ProgressBar, TierBadge } from '../../src/components/ui';
import {
  Exercise,
  getExerciseById,
  getExercisesByPattern,
  MovementPattern,
  TRACK_LABELS,
  TRACKS,
} from '../../src/data/exercises';
import { getTrackCompletion } from '../../src/lib/progress';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

export default function TracksScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { progress } = useAppState();
  const [expanded, setExpanded] = useState<MovementPattern | null>('wrist_prep');

  const trackStats = useMemo(
    () =>
      TRACKS.map((track) => ({
        track,
        ...getTrackCompletion(progress, track),
      })),
    [progress]
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>SKILL TREE</Text>
        <Text style={styles.title}>Training Tracks</Text>
        <Text style={styles.subtitle}>
          Five progressive paths. Each node unlocks when its prerequisites are mastered.
        </Text>

        {trackStats.map(({ track, completed, total, percent }) => {
          const isOpen = expanded === track;
          const exercises = getExercisesByPattern(track);
          return (
            <Card key={track} style={styles.trackCard}>
              <Pressable
                onPress={() => setExpanded(isOpen ? null : track)}
                style={({ pressed }) => [styles.trackHeader, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <View style={styles.trackTitleWrap}>
                  <Text style={styles.trackTitle}>{TRACK_LABELS[track]}</Text>
                  <Text style={styles.trackCount}>
                    {completed}/{total} mastered
                  </Text>
                </View>
                {isOpen ? (
                  <ChevronDown size={20} color={colors.textFaint} />
                ) : (
                  <ChevronRight size={20} color={colors.textFaint} />
                )}
              </Pressable>

              <ProgressBar value={percent / 100} tint={percent === 100 ? colors.accent : colors.info} />

              {isOpen ? (
                <View style={styles.nodeList}>
                  {exercises.map((exercise, index) => (
                    <TrackNode
                      key={exercise.exercise_id}
                      exercise={exercise}
                      index={index}
                      isLast={index === exercises.length - 1}
                      mastered={progress.exerciseProgress[exercise.exercise_id]?.mastered ?? false}
                      prereqMet={exercise.prerequisite_ids.every(
                        (id) => progress.exerciseProgress[id]?.mastered
                      )}
                      onPress={() => router.push(`/exercise/${exercise.exercise_id}`)}
                    />
                  ))}
                </View>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

function TrackNode({
  exercise,
  index,
  isLast,
  mastered,
  prereqMet,
  onPress,
}: {
  exercise: Exercise;
  index: number;
  isLast: boolean;
  mastered: boolean;
  prereqMet: boolean;
  onPress: () => void;
}) {
  const prerequisites = exercise.prerequisite_ids
    .map((id) => getExerciseById(id))
    .filter((value): value is Exercise => Boolean(value));

  const stateColor = mastered ? colors.accent : prereqMet ? colors.info : colors.textFaint;

  return (
    <View style={styles.nodeRow}>
      <View style={styles.rail}>
        <View style={[styles.nodeDot, { borderColor: stateColor }]}>
          <Text style={[styles.nodeDotText, { color: stateColor }]}>{exercise.level}</Text>
        </View>
        {!isLast ? <View style={styles.railLine} /> : null}
      </View>

      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.nodeBody, pressed && styles.pressed]}
      >
        <View style={styles.nodeHeader}>
          <Text style={styles.nodeName}>{exercise.name}</Text>
          <View style={styles.nodeBadges}>
            <TierBadge tier={exercise.difficulty_tier} />
            {mastered ? <Badge label="MASTERED" tone="accent" small /> : null}
          </View>
        </View>

        {prerequisites.length > 0 ? (
          <View style={styles.prereqRow}>
            <Link2 size={12} color={colors.textFaint} />
            {prerequisites.map((prereq) => (
              <Badge key={prereq.exercise_id} label={prereq.name} small />
            ))}
          </View>
        ) : (
          <Text style={styles.prereqNone}>No prerequisites — start here</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  eyebrow: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    marginTop: 2,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  trackCard: {
    gap: spacing.md,
  },
  trackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  trackTitleWrap: {
    gap: 2,
  },
  trackTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  trackCount: {
    color: colors.textFaint,
    fontSize: 12,
  },
  nodeList: {
    marginTop: spacing.sm,
    gap: 0,
  },
  nodeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rail: {
    alignItems: 'center',
    width: 30,
  },
  nodeDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  nodeDotText: {
    fontSize: 12,
    fontWeight: '800',
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  nodeBody: {
    flex: 1,
    paddingBottom: spacing.lg,
    gap: 6,
  },
  nodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  nodeName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  nodeBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  prereqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  prereqNone: {
    color: colors.textFaint,
    fontSize: 12,
    fontStyle: 'italic',
  },
});
