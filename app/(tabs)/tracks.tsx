import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronDown, ChevronRight, Link2, Lock } from 'lucide-react-native';

import { Badge, Card, ProgressBar, TierBadge } from '../../src/components/ui';
import {
  Exercise,
  getExerciseById,
  MovementPattern,
  TRACK_LABELS,
  TRACKS,
} from '../../src/data/exercises';
import { getTrackNodes } from '../../src/lib/progress';
import { RankInfo } from '../../src/lib/ranks';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

/**
 * The Roadmap is a **read-only** view of the skill DAG. Tapping a node opens
 * its form guide and common-mistakes modal — it never overrides the
 * auto-assigned session.
 */
export default function TracksScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { progress } = useAppState();
  const [expanded, setExpanded] = useState<MovementPattern | null>('wrist_prep');

  const trackStats = useMemo(
    () =>
      TRACKS.map((track) => ({
        track,
        nodes: getTrackNodes(progress, track),
      })),
    [progress]
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>ROADMAP</Text>
        <Text style={styles.title}>Skill Tree</Text>
        <Text style={styles.subtitle}>
          A read-only map of the prerequisite graph. Tap any node to open its form guide.
        </Text>

        {trackStats.map(({ track, nodes }) => {
          const isOpen = expanded === track;
          const completed = nodes.filter((node) => node.status === 'mastered').length;
          const percent = nodes.length === 0 ? 0 : completed / nodes.length;

          return (
            <Card key={track} style={styles.trackCard}>
              <Pressable
                onPress={() => setExpanded(isOpen ? null : track)}
                style={({ pressed }) => [styles.trackHeader, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
              >
                <View style={styles.trackTitleWrap}>
                  <Text style={styles.trackTitle}>{TRACK_LABELS[track]}</Text>
                  <Text style={styles.trackCount}>
                    {completed}/{nodes.length} mastered
                  </Text>
                </View>
                <View style={styles.trackRankRow}>
                  {nodes.map((node) => (
                    <View
                      key={node.exercise.exercise_id}
                      style={[styles.rankBadge, { borderColor: node.rank.color }]}
                    >
                      <Text style={[styles.rankBadgeText, { color: node.rank.color }]}>
                        {node.rank.label}
                      </Text>
                    </View>
                  ))}
                </View>
                {isOpen ? (
                  <ChevronDown size={20} color={colors.textFaint} />
                ) : (
                  <ChevronRight size={20} color={colors.textFaint} />
                )}
              </Pressable>

              <ProgressBar
                value={percent}
                tint={percent === 1 ? colors.accent : colors.info}
              />

              {isOpen ? (
                <View style={styles.nodeList}>
                  {nodes.map((node, index) => (
                    <TrackNode
                      key={node.exercise.exercise_id}
                      exercise={node.exercise}
                      rank={node.rank}
                      status={node.status}
                      index={index}
                      isLast={index === nodes.length - 1}
                      onPress={() => router.push(`/exercise/${node.exercise.exercise_id}`)}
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
  rank,
  status,
  index,
  isLast,
  onPress,
}: {
  exercise: Exercise;
  rank: RankInfo;
  status: 'mastered' | 'active' | 'locked';
  index: number;
  isLast: boolean;
  onPress: () => void;
}) {
  const prerequisites = exercise.prerequisite_ids
    .map((id) => getExerciseById(id))
    .filter((value): value is Exercise => Boolean(value));

  const stateColor =
    status === 'mastered' ? colors.accent : status === 'active' ? colors.info : colors.textFaint;

  return (
    <View style={styles.nodeRow}>
      <View style={styles.rail}>
        <View style={[styles.nodeDot, { borderColor: stateColor }]}>
          {status === 'mastered' ? (
            <Check size={14} color={stateColor} strokeWidth={3.2} />
          ) : status === 'locked' ? (
            <Lock size={12} color={stateColor} strokeWidth={2.6} />
          ) : (
            <Text style={[styles.nodeDotText, { color: stateColor }]}>{exercise.level}</Text>
          )}
        </View>
        {!isLast ? <View style={styles.railLine} /> : null}
      </View>

      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.nodeBody, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${exercise.name}, rank ${rank.label}, ${status}`}
      >
        <View style={styles.nodeHeader}>
          <Text
            style={[styles.nodeName, status === 'locked' && styles.nodeNameLocked]}
            numberOfLines={2}
          >
            {exercise.name}
          </Text>
          <View style={styles.nodeBadges}>
            <View style={[styles.rankBadge, { borderColor: rank.color }]}>
              <Text style={[styles.rankBadgeText, { color: rank.color }]}>{rank.label}</Text>
            </View>
            <Text style={styles.rankTitle}>{rank.title}</Text>
            <TierBadge tier={exercise.difficulty_tier} />
          </View>
        </View>

        <View style={styles.statusRow}>
          {status === 'mastered' ? (
            <Badge label="MASTERED" tone="accent" small />
          ) : status === 'active' ? (
            <Badge label="ACTIVE" tone="info" small />
          ) : (
            <Badge label="LOCKED" small />
          )}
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
  trackRankRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    maxWidth: 140,
    gap: 4,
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  nodeName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  nodeNameLocked: {
    color: colors.textMuted,
  },
  nodeBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  rankBadgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  rankTitle: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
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
