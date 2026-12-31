import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Clock, Repeat } from 'lucide-react-native';

import { Badge, Card, EmptyState, SectionTitle } from '../src/components/ui';
import { formatDuration } from '../src/data/cooldown';
import { getExerciseById } from '../src/data/exercises';
import { levelToRank } from '../src/lib/ranks';
import { useAppState } from '../src/state/AppState';
import { colors, radius, spacing } from '../src/theme';

/**
 * Workout history, personal records and session summary.
 *
 * Everything is read from the local `progress` state, so the screen works
 * fully offline and reflects work logged a second ago.
 */
export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { progress } = useAppState();

  const summary = useMemo(() => {
    const sessions = progress.sessions;
    const totals = sessions.reduce(
      (acc, session) => ({
        sets: acc.sets + (session.sets ?? 0),
        reps: acc.reps + (session.reps ?? 0),
        holdSeconds: acc.holdSeconds + (session.holdSeconds ?? 0),
      }),
      { sets: 0, reps: 0, holdSeconds: 0 }
    );

    return {
      workouts: sessions.filter((session) => session.completed).length,
      sets: totals.sets,
      reps: totals.reps,
      holdSeconds: totals.holdSeconds,
    };
  }, [progress.sessions]);

  const records = useMemo(() => {
    return Object.values(progress.exerciseProgress)
      .map((entry) => {
        const exercise = getExerciseById(entry.exerciseId);
        if (!exercise) return null;
        return {
          entry,
          exercise,
          rank: levelToRank(exercise.level),
        };
      })
      .filter((record): record is NonNullable<typeof record> => Boolean(record))
      .sort((a, b) => {
        if (a.entry.mastered !== b.entry.mastered) return a.entry.mastered ? -1 : 1;
        return b.entry.timesCompleted - a.entry.timesCompleted;
      });
  }, [progress.exerciseProgress]);

  const recentSessions = useMemo(
    () => [...progress.sessions].reverse().slice(0, 40),
    [progress.sessions]
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>History & PRs</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.card}>
          <View style={styles.summaryGrid}>
            <SummaryStat label="Workouts" value={String(summary.workouts)} />
            <SummaryStat label="Sets logged" value={summary.sets.toLocaleString()} />
            <SummaryStat label="Total reps" value={summary.reps.toLocaleString()} />
            <SummaryStat label="Hold time" value={formatDuration(summary.holdSeconds)} />
          </View>
        </Card>

        <SectionTitle
          title="Personal Records"
          subtitle="Your best logged performance for every exercise."
        />
        {records.length === 0 ? (
          <Card style={styles.card}>
            <EmptyState
              title="No records yet"
              message="Finish a guided session and your personal bests will appear here."
            />
          </Card>
        ) : (
          <Card style={styles.card}>
            {records.map(({ entry, exercise, rank }) => {
              const best =
                entry.bestReps !== null && entry.bestReps > 0
                  ? `${entry.bestReps} reps`
                  : entry.bestHoldSeconds !== null && entry.bestHoldSeconds > 0
                    ? `${entry.bestHoldSeconds}s hold`
                    : '—';
              return (
                <View key={exercise.exercise_id} style={styles.prRow}>
                  <View style={[styles.prRank, { borderColor: rank.color }]}>
                    <Text style={[styles.prRankText, { color: rank.color }]}>
                      {rank.label}
                    </Text>
                  </View>
                  <View style={styles.prInfo}>
                    <Text style={styles.prName} numberOfLines={1}>
                      {exercise.name}
                    </Text>
                    <Text style={styles.prMeta}>
                      {best} · {entry.timesCompleted} session
                      {entry.timesCompleted === 1 ? '' : 's'}
                    </Text>
                  </View>
                  {entry.mastered ? (
                    <Badge label="MASTERED" tone="accent" small />
                  ) : (
                    <Badge label="IN PROGRESS" tone="info" small />
                  )}
                </View>
              );
            })}
          </Card>
        )}

        <SectionTitle
          title="Recent Sessions"
          subtitle="Newest first, read straight from your device."
        />
        {recentSessions.length === 0 ? (
          <Card style={styles.card}>
            <EmptyState
              title="No sessions yet"
              message="Your completed and partial sessions will be listed here."
            />
          </Card>
        ) : (
          recentSessions.map((session, index) => {
            const names = session.exerciseIds
              .map((id) => getExerciseById(id)?.name ?? id)
              .filter(Boolean);
            const shown = names.slice(0, 4);
            const extra = names.length - shown.length;
            return (
              <Card key={`${session.date}-${index}`} style={styles.sessionCard}>
                <View style={styles.sessionHeader}>
                  <View style={styles.sessionDateWrap}>
                    <Text style={styles.sessionDate}>{formatSessionDate(session.date)}</Text>
                    <Text style={styles.sessionMeta}>
                      {session.completed ? 'Completed' : 'Partial'} ·{' '}
                      {(session.sets ?? 0).toLocaleString()} sets ·{' '}
                      {(session.reps ?? 0).toLocaleString()} reps
                      {(session.holdSeconds ?? 0) > 0
                        ? ` · ${formatDuration(session.holdSeconds ?? 0)} hold`
                        : ''}
                    </Text>
                  </View>
                  <Badge label={`+${session.xpEarned} XP`} tone="accent" small />
                </View>
                <View style={styles.sessionFooter}>
                  <Clock size={14} color={colors.textFaint} />
                  <Text style={styles.sessionMeta}>
                    {formatDuration(session.durationSeconds ?? 0)}
                  </Text>
                  <Repeat size={14} color={colors.textFaint} />
                  <Text style={styles.sessionMeta}>
                    {shown.join(', ')}
                    {extra > 0 ? ` +${extra} more` : ''}
                  </Text>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryStat}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function formatSessionDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  headerSpacer: { width: 22 },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  card: { gap: spacing.sm },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  summaryStat: { width: '48%' },
  summaryValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  summaryLabel: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  prRank: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prRankText: { fontSize: 13, fontWeight: '900' },
  prInfo: { flex: 1, gap: 2 },
  prName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  prMeta: { color: colors.textFaint, fontSize: 11, fontWeight: '600' },
  sessionCard: { gap: spacing.sm },
  sessionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sessionDateWrap: { flex: 1, gap: 2 },
  sessionDate: { color: colors.text, fontSize: 14, fontWeight: '800' },
  sessionMeta: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  sessionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
});
