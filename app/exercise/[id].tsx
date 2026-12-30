import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Award,
  ChevronLeft,
  ChevronRight,
  Link2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';

import { ExerciseBadge } from '../../src/components/ExerciseBadge';
import { ExerciseMannequin } from '../../src/components/ExerciseMannequin';
import {
  Badge,
  Card,
  EmptyState,
  PrimaryButton,
  SectionTitle,
  TierBadge,
} from '../../src/components/ui';
import {
  getExerciseById,
  getJointFriendlyAlternatives,
  getPrerequisites,
} from '../../src/data/exercises';
import { getBadgeDefinition, withAlpha } from '../../src/lib/badges';
import {
  canTryNextLevel,
  getNextOnPath,
  meetsMasteryCriteria,
  targetsForProfile,
} from '../../src/lib/progress';
import { levelToRank } from '../../src/lib/ranks';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

type Tab = 'how' | 'mistakes' | 'safety';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, progress, logExercise, applyCompletionChoice, toggleShowcase } = useAppState();

  const [tab, setTab] = useState<Tab>('how');
  const [activeMistakeId, setActiveMistakeId] = useState<string | null>(null);

  // Logging state
  const [sets, setSets] = useState<string>('');
  const [reps, setReps] = useState<string>('');
  const [hold, setHold] = useState<string>('');
  const [skipTestPassed, setSkipTestPassed] = useState(false);

  // Completion sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [unlockedBadgeIds, setUnlockedBadgeIds] = useState<string[]>([]);
  const [celebration, setCelebration] = useState(false);

  const exercise = useMemo(() => (id ? getExerciseById(id) : undefined), [id]);

  const entry = exercise ? progress.exerciseProgress[exercise.exercise_id] : undefined;
  const mastered = entry?.mastered ?? false;

  const targets = useMemo(
    () => (exercise ? targetsForProfile(exercise, profile) : null),
    [exercise, profile]
  );

  const nextExercise = useMemo(() => {
    if (!exercise) return undefined;
    return getNextOnPath(
      [profile.activeGoal, ...profile.secondaryGoals],
      exercise.exercise_id,
      progress
    );
  }, [exercise, profile, progress]);

  const tryNext = useMemo(() => {
    if (!exercise) return { allowed: false as const };
    return canTryNextLevel(exercise, profile, nextExercise);
  }, [exercise, profile, nextExercise]);

  const handleLog = useCallback(() => {
    if (!exercise || !targets) return;

    const log = {
      sets: Number.parseInt(sets, 10) || targets.sets,
      reps: targets.reps === null ? null : Number.parseInt(reps, 10) || targets.reps,
      holdSeconds:
        targets.holdSeconds === null
          ? null
          : Number.parseInt(hold, 10) || targets.holdSeconds,
    };

    const met = meetsMasteryCriteria(exercise, log);
    logExercise(exercise.exercise_id, log);

    if (met) {
      const result = applyCompletionChoice(exercise.exercise_id, 'advance');
      setUnlockedBadgeIds(result.unlockedBadgeIds);
      setCelebration(result.unlockedBadgeIds.length > 0);
      setSheetOpen(true);
    }
  }, [exercise, targets, sets, reps, hold, logExercise, applyCompletionChoice]);

  const handleIncrease = useCallback(() => {
    if (!exercise) return;
    applyCompletionChoice(exercise.exercise_id, 'increase');
    setSheetOpen(false);
  }, [exercise, applyCompletionChoice]);

  const handleAdvance = useCallback(() => {
    if (!exercise) return;
    const result = applyCompletionChoice(exercise.exercise_id, 'advance');
    setUnlockedBadgeIds(result.unlockedBadgeIds);
    setCelebration(result.unlockedBadgeIds.length > 0);
    setSheetOpen(false);
  }, [exercise, applyCompletionChoice]);

  const handleTryNextLevel = useCallback(() => {
    if (!exercise) return;
    const result = applyCompletionChoice(exercise.exercise_id, 'advance', {
      skipTest: true,
      skipTestPassed: skipTestPassed,
    });
    setUnlockedBadgeIds(result.unlockedBadgeIds);
    setCelebration(result.unlockedBadgeIds.length > 0);
    setSheetOpen(false);
  }, [exercise, applyCompletionChoice, skipTestPassed]);

  if (!exercise) {
    return (
      <View style={styles.screen}>
        <EmptyState title="Exercise not found" message="This exercise is not in the database." />
      </View>
    );
  }

  const criteria = exercise.mastery_criteria;
  const prerequisites = getPrerequisites(exercise);
  const alternatives = getJointFriendlyAlternatives(exercise);
  const badge = getBadgeDefinition(exercise);
  const rank = levelToRank(exercise.level);
  const targetSets = entry?.currentTargetSets ?? targets?.sets ?? criteria.sets;
  const targetReps = entry?.currentTargetReps ?? targets?.reps ?? criteria.reps;
  const targetHold =
    entry?.currentTargetHoldSeconds ?? targets?.holdSeconds ?? criteria.hold_seconds;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.navBar}>
        <Pressable onPress={() => router.back()} style={styles.backButton} accessibilityRole="button">
          <ChevronLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {exercise.name}
        </Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.title}>{exercise.name}</Text>
          <View style={styles.badgeRow}>
            <TierBadge tier={exercise.difficulty_tier} />
            <View style={[styles.rankPill, { borderColor: rank.color, backgroundColor: withAlpha(rank.color, 0.14) }]}>
              <Text style={[styles.rankPillText, { color: rank.color }]}>
                {rank.label} · {rank.title}
              </Text>
            </View>
            <Badge label={exercise.movement_pattern.replace('_', ' ')} small />
            {mastered ? <Badge label="MASTERED" tone="accent" small /> : null}
          </View>
        </View>

        <Card style={styles.mannequinCard}>
          <ExerciseMannequin
            animation={exercise.animation}
            exerciseId={exercise.exercise_id}
            activeMistakeId={activeMistakeId}
            width={250}
            height={280}
          />
          <View style={styles.chipWrap}>
            <Pressable
              onPress={() => setActiveMistakeId(null)}
              style={[styles.modeChip, !activeMistakeId && styles.modeChipActive]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.modeChipText,
                  !activeMistakeId && styles.modeChipTextActive,
                ]}
              >
                Correct Form
              </Text>
            </Pressable>
            {exercise.common_mistakes.map((mistake) => (
              <Pressable
                key={mistake.mistake_id}
                onPress={() => setActiveMistakeId(mistake.mistake_id)}
                style={[
                  styles.modeChip,
                  styles.modeChipMistake,
                  activeMistakeId === mistake.mistake_id && styles.modeChipMistakeActive,
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.modeChipText,
                    styles.modeChipTextMistake,
                    activeMistakeId === mistake.mistake_id && styles.modeChipTextMistakeActive,
                  ]}
                >
                  {mistake.title}
                </Text>
              </Pressable>
            ))}
          </View>
          {activeMistakeId ? (
            <View style={styles.mistakeBanner}>
              <AlertTriangle size={15} color={colors.danger} />
              <Text style={styles.mistakeBannerText}>
                Showing what goes wrong — red joints highlight the fault.
              </Text>
            </View>
          ) : null}
        </Card>

        <SectionTitle title="Log your set" subtitle="Real sets decide mastery" />
        <Card style={styles.logCard}>
          <View style={styles.logRow}>
            <LogField
              label="Sets"
              value={sets}
              onChange={setSets}
              placeholder={String(targetSets)}
            />
            {targetReps !== null ? (
              <LogField
                label="Reps"
                value={reps}
                onChange={setReps}
                placeholder={String(targetReps)}
              />
            ) : null}
            {targetHold !== null ? (
              <LogField
                label="Hold (s)"
                value={hold}
                onChange={setHold}
                placeholder={String(targetHold)}
              />
            ) : null}
          </View>

          <Text style={styles.logHint}>
            Mastery target: {criteria.sets} sets ×{' '}
            {criteria.reps ?? `${criteria.hold_seconds}s hold`} · tempo {criteria.tempo} · rest{' '}
            {criteria.rest_seconds}s
          </Text>

          <PrimaryButton label="Log set" onPress={handleLog} icon={<TrendingUp size={16} color="#052E16" />} />

          {!mastered && tryNext.allowed && nextExercise ? (
            <>
              <Pressable
                style={styles.skipTestRow}
                onPress={() => setSkipTestPassed((value) => !value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: skipTestPassed }}
              >
                <View style={[styles.checkbox, skipTestPassed && styles.checkboxChecked]}>
                  {skipTestPassed ? (
                    <Text style={styles.checkmark}>✓</Text>
                  ) : null}
                </View>
                <Text style={styles.skipTestText}>
                  I passed the skip test for {nextExercise.name}
                </Text>
              </Pressable>
              <Text style={styles.skipTestHint}>{exercise.skip_test_description}</Text>
              <PrimaryButton
                label={`Try ${nextExercise.name}`}
                tone="ghost"
                onPress={handleTryNextLevel}
                disabled={!skipTestPassed}
                icon={<ChevronRight size={15} color={colors.text} />}
              />
            </>
          ) : null}

          {!mastered && !tryNext.allowed && tryNext.reason ? (
            <View style={styles.lockedNote}>
              <ShieldCheck size={14} color={colors.textFaint} />
              <Text style={styles.lockedNoteText}>{tryNext.reason}</Text>
            </View>
          ) : null}
        </Card>

        <SectionTitle title="Targets" />
        <Card style={styles.statsGrid}>
          <Stat label="Sets" value={String(targetSets)} />
          <Stat label="Reps" value={targetReps === null ? '—' : String(targetReps)} />
          <Stat label="Hold" value={targetHold === null ? '—' : `${targetHold}s`} />
          <Stat label="Rest" value={`${criteria.rest_seconds}s`} />
          <Stat label="Tempo" value={criteria.tempo} wide />
          <Stat label="XP reward" value={`+${exercise.base_xp}`} tone="accent" />
        </Card>

        <View style={styles.tabs}>
          {(
            [
              ['how', 'How To'],
              ['mistakes', 'Common Mistakes'],
              ['safety', 'Safety'],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              style={[styles.tab, tab === key && styles.tabActive]}
              accessibilityRole="button"
            >
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'how' ? (
          <Card style={styles.card}>
            <GuideBlock title="Setup" items={exercise.form_guide.setup_steps} />
            <GuideBlock title="Execution cues" items={exercise.form_guide.execution_cues} />
            <View style={styles.divider} />
            <Text style={styles.guideLabel}>Breathing</Text>
            <Text style={styles.guideText}>{exercise.form_guide.breathing}</Text>
            <Text style={styles.guideLabel}>Muscles to feel</Text>
            <Text style={styles.guideText}>{exercise.form_guide.muscles_to_feel}</Text>
            <Text style={[styles.guideLabel, { color: colors.warn }]}>Avoid feeling</Text>
            <Text style={styles.guideText}>{exercise.form_guide.avoid_feeling}</Text>
            <View style={styles.divider} />
            <Text style={styles.guideLabel}>Skip test</Text>
            <Text style={styles.guideText}>{exercise.skip_test_description}</Text>
            <Text style={styles.guideLabel}>Primary muscles</Text>
            <View style={styles.badgeRow}>
              {exercise.primary_muscles.map((muscle) => (
                <Badge key={muscle} label={muscle.replace(/_/g, ' ')} tone="accent" small />
              ))}
            </View>
            <Text style={styles.guideLabel}>Secondary muscles</Text>
            <View style={styles.badgeRow}>
              {exercise.secondary_muscles.map((muscle) => (
                <Badge key={muscle} label={muscle.replace(/_/g, ' ')} small />
              ))}
            </View>
          </Card>
        ) : null}

        {tab === 'mistakes' ? (
          <View style={styles.mistakeList}>
            {exercise.common_mistakes.map((mistake) => (
              <Pressable
                key={mistake.mistake_id}
                onPress={() => setActiveMistakeId(mistake.mistake_id)}
                style={({ pressed }) => [pressed && { opacity: 0.75 }]}
              >
                <Card style={styles.card}>
                  <View style={styles.mistakeHeader}>
                    <AlertTriangle size={16} color={colors.danger} />
                    <Text style={styles.mistakeTitle}>{mistake.title}</Text>
                  </View>
                  <Text style={styles.guideLabel}>Why it matters</Text>
                  <Text style={styles.guideText}>{mistake.why_it_matters}</Text>
                  <Text style={styles.guideLabel}>Fix</Text>
                  <Text style={[styles.guideText, { color: colors.accent }]}>{mistake.fix}</Text>
                  <View style={styles.badgeRow}>
                    {mistake.broken_joints.map((joint) => (
                      <Badge key={joint} label={joint.replace(/_/g, ' ')} tone="danger" small />
                    ))}
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}

        {tab === 'safety' ? (
          <View style={styles.mistakeList}>
            <Card style={styles.card}>
              <View style={styles.mistakeHeader}>
                <ShieldCheck size={16} color={colors.warn} />
                <Text style={styles.mistakeTitle}>Safety notes</Text>
              </View>
              <Text style={styles.guideText}>{exercise.skip_test_description}</Text>
              <Text style={styles.guideLabel}>Contraindications</Text>
              <View style={styles.badgeRow}>
                {exercise.contraindication_tags.length === 0 ? (
                  <Badge label="None recorded" tone="accent" small />
                ) : (
                  exercise.contraindication_tags.map((tag) => (
                    <Badge key={tag} label={tag.replace(/_/g, ' ')} tone="warn" small />
                  ))
                )}
              </View>
              {exercise.is_straight_arm_tendon_intensive ? (
                <Text style={[styles.guideText, { color: colors.warn }]}>
                  Straight-arm tendon intensive — keep reps low and stop at any tendon pain.
                </Text>
              ) : null}
              {!exercise.age_safe_under_18 ? (
                <Text style={[styles.guideText, { color: colors.danger }]}>
                  Not recommended under 18.
                </Text>
              ) : null}
            </Card>

            {prerequisites.length > 0 ? (
              <Card style={styles.card}>
                <Text style={styles.mistakeTitle}>Prerequisites</Text>
                {prerequisites.map((prereq) => (
                  <Pressable
                    key={prereq.exercise_id}
                    onPress={() => router.push(`/exercise/${prereq.exercise_id}`)}
                    style={styles.linkRow}
                  >
                    <Link2 size={14} color={colors.info} />
                    <Text style={styles.linkText}>{prereq.name}</Text>
                  </Pressable>
                ))}
              </Card>
            ) : null}

            <Card style={styles.card}>
              <Text style={styles.mistakeTitle}>Joint-friendly alternatives</Text>
              {alternatives.length === 0 ? (
                <Text style={styles.guideText}>No alternatives recorded for this exercise.</Text>
              ) : (
                alternatives.map((alt) => (
                  <Pressable
                    key={alt.exercise_id}
                    onPress={() => router.push(`/exercise/${alt.exercise_id}`)}
                    style={styles.linkRow}
                  >
                    <Link2 size={14} color={colors.info} />
                    <View style={styles.linkTextWrap}>
                      <Text style={styles.linkText}>{alt.name}</Text>
                      <Text style={styles.linkMeta}>
                        {levelToRank(alt.level).label} · {alt.difficulty_tier}
                        {profile.activePainTags.length > 0 ? ' · adapts to your pain tags' : ''}
                      </Text>
                    </View>
                  </Pressable>
                ))
              )}
            </Card>
          </View>
        ) : null}
      </ScrollView>

      {/* Two-button completion sheet */}
      <Modal
        visible={sheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSheetOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            {celebration ? (
              <View style={styles.celebration}>
                <Sparkles size={20} color={colors.accent} />
                <Text style={styles.celebrationTitle}>
                  Badge unlocked — {rank.label} {rank.title}!
                </Text>
              </View>
            ) : (
              <Text style={styles.modalTitle}>Session logged</Text>
            )}

            {unlockedBadgeIds.length > 0 ? (
              <View style={styles.unlockedRow}>
                {unlockedBadgeIds.map((badgeId) => {
                  const definition = getBadgeDefinition(
                    getExerciseById(badgeId.replace(/^badge_/, '')) ?? exercise
                  );
                  return (
                    <View key={badgeId} style={styles.unlockedItem}>
                      <ExerciseBadge badge={definition} size={72} />
                      <Text style={styles.unlockedName}>{definition.title}</Text>
                      <Pressable
                        style={styles.showcaseButton}
                        onPress={() => {
                          toggleShowcase(badgeId);
                          setSheetOpen(false);
                        }}
                      >
                        <Award size={13} color={colors.bg} />
                        <Text style={styles.showcaseButtonText}>Showcase on Profile</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <Text style={styles.modalSubtitle}>
              Mastery criteria met. How do you want to continue?
            </Text>

            <Pressable style={styles.choiceCard} onPress={handleIncrease}>
              <View style={styles.choiceText}>
                <Text style={styles.choiceTitle}>Increase Reps / Hold</Text>
                <Text style={styles.choiceDescription}>
                  Stay on {exercise.name} next session with a higher target
                  {targetReps !== null
                    ? ` (${Math.min(25, targetReps + 2)} reps)`
                    : targetHold !== null
                      ? ` (${Math.min(90, targetHold + 5)}s hold)`
                      : ''}
                  .
                </Text>
              </View>
              <ChevronRight size={18} color={colors.accent} />
            </Pressable>

            <Pressable style={styles.choiceCard} onPress={handleAdvance}>
              <View style={styles.choiceText}>
                <Text style={styles.choiceTitle}>Move to Next Level</Text>
                <Text style={styles.choiceDescription}>
                  {nextExercise
                    ? `Preview ${nextExercise.name} and unlock its path.`
                    : 'You have reached the end of this path.'}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.accent} />
            </Pressable>

            {nextExercise ? (
              <Pressable
                style={styles.nextPreview}
                onPress={() => {
                  setSheetOpen(false);
                  router.push(`/exercise/${nextExercise.exercise_id}`);
                }}
              >
                <ExerciseMannequin
                  animation={nextExercise.animation}
                  exerciseId={nextExercise.exercise_id}
                  width={110}
                  height={110}
                  frozen
                />
                <View style={styles.nextPreviewText}>
                  <Text style={styles.nextPreviewLabel}>NEXT ON YOUR PATH</Text>
                  <Text style={styles.nextPreviewName}>{nextExercise.name}</Text>
                  <Text style={styles.nextPreviewMeta}>
                    Rank {levelToRank(nextExercise.level).label} · {nextExercise.base_xp} XP
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function LogField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.logField}>
      <Text style={styles.logFieldLabel}>{label}</Text>
      <TextInput
        style={styles.logInput}
        value={value}
        onChangeText={(next) => onChange(next.replace(/[^0-9]/g, ''))}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        keyboardType="number-pad"
        accessibilityLabel={label}
      />
    </View>
  );
}

function GuideBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <View style={styles.guideBlock}>
      <Text style={styles.guideLabel}>{title}</Text>
      {items.map((item, index) => (
        <View key={`${title}-${index}`} style={styles.bulletRow}>
          <View style={styles.bullet} />
          <Text style={styles.guideText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function Stat({
  label,
  value,
  tone,
  wide,
}: {
  label: string;
  value: string;
  tone?: 'accent';
  wide?: boolean;
}) {
  return (
    <View style={[styles.stat, wide && styles.statWide]}>
      <Text style={[styles.statValue, tone === 'accent' && { color: colors.accent }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
  },
  content: {
    paddingHorizontal: spacing.lg,
  },
  headerBlock: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rankPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  rankPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  mannequinCard: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  modeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
    minHeight: 36,
    justifyContent: 'center',
  },
  modeChipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentDim,
  },
  modeChipMistake: {
    borderColor: colors.dangerDim,
  },
  modeChipMistakeActive: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerDim,
  },
  modeChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  modeChipTextActive: {
    color: colors.accent,
  },
  modeChipTextMistake: {
    color: colors.textMuted,
  },
  modeChipTextMistakeActive: {
    color: colors.danger,
  },
  mistakeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerDim,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  mistakeBannerText: {
    color: colors.danger,
    fontSize: 12,
    flex: 1,
  },
  logCard: {
    gap: spacing.md,
  },
  logRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  logField: {
    flex: 1,
  },
  logFieldLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  logInput: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  logHint: {
    color: colors.textFaint,
    fontSize: 11,
    lineHeight: 16,
  },
  skipTestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkmark: {
    color: colors.bg,
    fontSize: 12,
    fontWeight: '900',
  },
  skipTestText: {
    color: colors.text,
    fontSize: 13,
    flex: 1,
  },
  skipTestHint: {
    color: colors.textFaint,
    fontSize: 11,
    lineHeight: 16,
    marginTop: -spacing.sm,
  },
  lockedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  lockedNoteText: {
    color: colors.textFaint,
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  stat: {
    width: '30%',
    minWidth: 90,
    flexGrow: 1,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  statWide: {
    width: '62%',
  },
  statValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    color: colors.textFaint,
    fontSize: 11,
    marginTop: 2,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radius.sm,
  },
  tabActive: {
    backgroundColor: colors.cardAlt,
  },
  tabText: {
    color: colors.textFaint,
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.text,
  },
  card: {
    gap: spacing.sm,
  },
  mistakeList: {
    gap: spacing.md,
  },
  guideBlock: {
    gap: 4,
  },
  guideLabel: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  guideText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.accent,
    marginTop: 8,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  mistakeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mistakeTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    minHeight: 32,
  },
  linkTextWrap: {
    flex: 1,
  },
  linkText: {
    color: colors.info,
    fontSize: 14,
    fontWeight: '600',
  },
  linkMeta: {
    color: colors.textFaint,
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  celebration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  celebrationTitle: {
    color: colors.accent,
    fontSize: 20,
    fontWeight: '800',
  },
  unlockedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  unlockedItem: {
    alignItems: 'center',
    gap: 6,
    width: 150,
  },
  unlockedName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  showcaseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  showcaseButtonText: {
    color: colors.bg,
    fontSize: 11,
    fontWeight: '800',
  },
  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  choiceText: {
    flex: 1,
  },
  choiceTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  choiceDescription: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  nextPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  nextPreviewText: {
    flex: 1,
  },
  nextPreviewLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  nextPreviewName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 3,
  },
  nextPreviewMeta: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
});
