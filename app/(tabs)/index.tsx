import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Flame, Play, Target, TrendingUp } from 'lucide-react-native';

import { ExerciseMannequin } from '../../src/components/ExerciseMannequin';
import {
  Badge,
  Card,
  LoadingState,
  PrimaryButton,
  ProgressBar,
  SectionTitle,
} from '../../src/components/ui';
import { getExerciseById } from '../../src/data/exercises';
import { levelFromXp } from '../../src/lib/progress';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { hydrated, progress, dailyExercises, quests, completeSession } = useAppState();
  const [completed, setCompleted] = useState(false);

  const level = useMemo(() => levelFromXp(progress.totalXp), [progress.totalXp]);
  const totalXp = dailyExercises.reduce((sum, exercise) => sum + exercise.base_xp, 0);
  const featured = dailyExercises[0];

  if (!hydrated) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <LoadingState label="Preparing your session…" />
      </View>
    );
  }

  const handleComplete = () => {
    completeSession(dailyExercises.map((exercise) => exercise.exercise_id));
    setCompleted(true);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.eyebrow}>TODAY'S SESSION</Text>
            <Text style={styles.title}>Foundation Builder</Text>
          </View>
          <View style={styles.streakBadge}>
            <Flame size={16} color={colors.warn} />
            <Text style={styles.streakText}>{progress.currentStreak}d</Text>
          </View>
        </View>

        <Card style={styles.xpCard}>
          <View style={styles.xpHeader}>
            <View>
              <Text style={styles.xpLabel}>LEVEL {level.level}</Text>
              <Text style={styles.xpValue}>{progress.totalXp} XP</Text>
            </View>
            <TrendingUp size={20} color={colors.accent} />
          </View>
          <ProgressBar value={level.xpIntoLevel / level.xpForLevel} />
          <Text style={styles.xpHint}>
            {level.xpForLevel - level.xpIntoLevel} XP to Level {level.level + 1}
          </Text>
        </Card>

        <SectionTitle title="Daily Workout" />
        <Card style={styles.workoutCard}>
          <View style={styles.workoutTop}>
            <View style={styles.workoutMeta}>
              <Badge label={`${dailyExercises.length} exercises`} tone="info" small />
              <Badge label={`${totalXp} XP`} tone="accent" small />
              <Badge label={`~${dailyExercises.length * 4} min`} small />
            </View>
          </View>

          {featured ? (
            <Pressable
              onPress={() => router.push(`/exercise/${featured.exercise_id}`)}
              style={({ pressed }) => [styles.featured, pressed && styles.pressed]}
            >
              <View style={styles.featuredText}>
                <Text style={styles.featuredLabel}>UP NEXT</Text>
                <Text style={styles.featuredName}>{featured.name}</Text>
                <Text style={styles.featuredMeta}>
                  {featured.mastery_criteria.sets} sets ×{' '}
                  {featured.mastery_criteria.reps ?? 'hold'} ·{' '}
                  {featured.movement_pattern.replace('_', ' ')}
                </Text>
              </View>
              <ExerciseMannequin animation={featured.animation} width={150} height={150} frozen />
            </Pressable>
          ) : null}

          <View style={styles.exerciseList}>
            {dailyExercises.map((exercise, index) => (
              <Pressable
                key={exercise.exercise_id}
                onPress={() => router.push(`/exercise/${exercise.exercise_id}`)}
                style={({ pressed }) => [styles.miniRow, pressed && styles.pressed]}
              >
                <View style={styles.miniIndex}>
                  <Text style={styles.miniIndexText}>{index + 1}</Text>
                </View>
                <View style={styles.miniInfo}>
                  <Text style={styles.miniName}>{exercise.name}</Text>
                  <Text style={styles.miniMeta}>
                    {exercise.mastery_criteria.sets} × {exercise.mastery_criteria.reps ?? 'hold'} ·{' '}
                    {exercise.base_xp} XP
                  </Text>
                </View>
                <Target size={16} color={colors.textFaint} />
              </Pressable>
            ))}
          </View>

          <PrimaryButton
            label={completed ? 'Session logged' : 'Complete session'}
            onPress={handleComplete}
            disabled={completed}
            icon={
              completed ? (
                <Check size={18} color="#052E16" />
              ) : (
                <Play size={18} color="#052E16" />
              )
            }
          />
        </Card>

        <SectionTitle title="Daily Quests" />
        <View style={styles.questGrid}>
          {quests.map((quest) => (
            <Card key={quest.id} style={styles.questCard}>
              <View style={styles.questIcon}>
                {quest.icon === 'flame' ? (
                  <Flame size={18} color={colors.warn} />
                ) : quest.icon === 'target' ? (
                  <Target size={18} color={colors.info} />
                ) : (
                  <Check size={18} color={colors.accent} />
                )}
              </View>
              <Text style={styles.questTitle}>{quest.title}</Text>
              <Text style={styles.questDesc}>{quest.description}</Text>
              <View style={styles.questFooter}>
                <Badge label={`+${quest.xpReward} XP`} tone="accent" small />
                <Text style={styles.questTarget}>0/{quest.target}</Text>
              </View>
            </Card>
          ))}
        </View>

        <SectionTitle title="Session Details" />
        <Card>
          {dailyExercises.slice(0, 3).map((exercise) => {
            const details = getExerciseById(exercise.exercise_id);
            return (
              <View key={exercise.exercise_id} style={styles.detailLine}>
                <Text style={styles.detailName}>{details?.name}</Text>
                <Text style={styles.detailValue}>
                  {details?.mastery_criteria.tempo} · rest {details?.mastery_criteria.rest_seconds}s
                </Text>
              </View>
            );
          })}
        </Card>
      </ScrollView>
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
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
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
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  streakText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  xpCard: {
    gap: spacing.sm,
  },
  xpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  xpLabel: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  xpValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
  },
  xpHint: {
    color: colors.textFaint,
    fontSize: 12,
  },
  workoutCard: {
    gap: spacing.lg,
  },
  workoutTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  workoutMeta: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  featured: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
  featuredText: {
    flex: 1,
    gap: 4,
  },
  featuredLabel: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  featuredName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  featuredMeta: {
    color: colors.textMuted,
    fontSize: 12,
  },
  exerciseList: {
    gap: spacing.sm,
  },
  miniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  miniIndex: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniIndexText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  miniInfo: {
    flex: 1,
  },
  miniName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  miniMeta: {
    color: colors.textFaint,
    fontSize: 12,
  },
  questGrid: {
    gap: spacing.md,
  },
  questCard: {
    gap: spacing.sm,
  },
  questIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  questDesc: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  questFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  questTarget: {
    color: colors.textFaint,
    fontSize: 12,
    fontWeight: '600',
  },
  detailLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  detailName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  detailValue: {
    color: colors.textFaint,
    fontSize: 12,
  },
});
