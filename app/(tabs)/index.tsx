import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  CloudOff,
  Flame,
  Snowflake,
  Play,
  Repeat,
  ShieldAlert,
  Target,
  TrendingUp,
  X,
} from 'lucide-react-native';

import { ExerciseMannequin } from '../../src/components/ExerciseMannequin';
import {
  Badge,
  Card,
  EmptyState,
  LoadingState,
  PrimaryButton,
  ProgressBar,
  SectionTitle,
} from '../../src/components/ui';
import { TRACK_LABELS } from '../../src/data/exercises';
import { checkServerAccess } from '../../src/data/exerciseStore';
import {
  AssignedExercise,
  DailyQuest,
  GOALS,
  GoalId,
  ProgressState,
  getGoal,
  levelFromXp,
} from '../../src/lib/progress';
import { buildSessionPlan } from '../../src/lib/session';
import { formatDistance } from '../../src/lib/steps';
import { levelToRank, xpLevelToUserRank } from '../../src/lib/ranks';
import { withAlpha } from '../../src/lib/badges';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    hydrated,
    profile,
    progress,
    assigned,
    quests,
    setActiveGoal,
    swapExercise,
    activeSession,
    todayKey,
    offlinePreview,
  } = useAppState();

  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [swapped, setSwapped] = useState<Record<string, string>>({});
  /** The aim the athlete picked but that could not be applied (offline). */
  const [pendingGoal, setPendingGoal] = useState<GoalId | null>(null);
  const [goalNoticeOpen, setGoalNoticeOpen] = useState(false);
  const [goalNotice, setGoalNotice] = useState<{
    message: string;
    detail?: string;
  }>({ message: '' });
  const [goalPending, setGoalPending] = useState(false);

  const level = useMemo(() => levelFromXp(progress.totalXp), [progress.totalXp]);
  const playerRank = useMemo(() => xpLevelToUserRank(level.level), [level.level]);
  const goal = getGoal(profile.activeGoal);
  const featured = assigned.main[0] ?? assigned.warmup[0];

  const totalXp = useMemo(
    () => assigned.all.reduce((sum, item) => sum + item.xp, 0),
    [assigned]
  );

  const handleSwap = useCallback(
    (item: AssignedExercise) => {
      const alternative = swapExercise(item.exercise.exercise_id);
      if (!alternative) return;
      setSwapped((current) => ({
        ...current,
        [item.exercise.exercise_id]: alternative.exercise_id,
      }));
    },
    [swapExercise]
  );

  const plan = useMemo(
    () => buildSessionPlan(profile, progress, todayKey),
    [profile, progress, todayKey]
  );

  const warmupCount = plan.warmup.length;
  const exerciseCount = plan.main.length + warmupCount;
  // A session is only resumable when it belongs to today — the session player
  // restores yesterday's progress into a fresh session instead.
  const resumable =
    activeSession !== null &&
    !activeSession.finished &&
    activeSession.date === todayKey;

  const handleStart = useCallback(() => {
    router.push('/session');
  }, [router]);

  /**
   * Changing the aim re-assigns today's workout, which needs the server to
   * hand out the new nodes. When the server is unreachable the aim is *not*
   * changed — the athlete gets the offline notice with a Retry instead.
   */
  const applyGoal = useCallback(
    async (goalId: GoalId) => {
      // Local Preview has no server at all: the aim is a local preference and
      // the bundled catalog is the only source of truth, so it applies
      // immediately (the "Offline Preview" badge explains the mode).
      if (offlinePreview) {
        setActiveGoal(goalId);
        setGoalSheetOpen(false);
        return;
      }

      setGoalPending(true);
      const access = await checkServerAccess();
      setGoalPending(false);

      if (!access.ok) {
        setPendingGoal(goalId);
        setGoalNotice({ message: access.message, detail: access.detail });
        setGoalNoticeOpen(true);
        return;
      }

      setActiveGoal(goalId);
      setGoalSheetOpen(false);
    },
    [offlinePreview, setActiveGoal]
  );

  if (!hydrated) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <LoadingState label="Preparing your session…" />
      </View>
    );
  }

  const renderAssignedRow = (item: AssignedExercise, index: number) => {
    const swappedTo = swapped[item.exercise.exercise_id];
    const alternative = swappedTo
      ? (assigned.all.find((entry) => entry.exercise.exercise_id === swappedTo)?.exercise ?? null)
      : null;
    const displayName = alternative ? alternative.name : item.exercise.name;
    const exerciseRank = levelToRank(
      (alternative ?? item.exercise).level
    );
    const target = alternative
      ? `${alternative.mastery_criteria.sets} × ${
          alternative.mastery_criteria.reps ?? `${alternative.mastery_criteria.hold_seconds}s`
        }`
      : `${item.targetSets} × ${
          item.targetReps ?? `${item.targetHoldSeconds ?? 0}s`
        }`;

    return (
      <View key={item.exercise.exercise_id} style={styles.assignedRow}>
        <Pressable
          style={({ pressed }) => [styles.assignedMain, pressed && styles.pressed]}
          onPress={() => router.push(`/exercise/${item.exercise.exercise_id}`)}
        >
          <View style={styles.assignedIndex}>
            <Text style={styles.assignedIndexText}>{index + 1}</Text>
          </View>
          <View style={styles.assignedInfo}>
            <Text style={styles.assignedName}>{displayName}</Text>
            <View style={styles.assignedMetaRow}>
              <Text style={styles.assignedMeta}>
                {target} · {TRACK_LABELS[item.exercise.movement_pattern]} ·{' '}
                {item.exercise.base_xp} XP
              </Text>
              <View
                style={[styles.assignedRank, { borderColor: exerciseRank.color }]}
              >
                <Text style={[styles.assignedRankText, { color: exerciseRank.color }]}>
                  {exerciseRank.label}
                </Text>
              </View>
            </View>
          </View>
          <Target size={16} color={colors.textFaint} />
        </Pressable>

        {alternative ? (
          <Pressable
            style={styles.swapNote}
            onPress={() =>
              setSwapped((current) => {
                const next = { ...current };
                delete next[item.exercise.exercise_id];
                return next;
              })
            }
          >
            <Repeat size={12} color={colors.info} />
            <Text style={styles.swapNoteText}>Swapped to {alternative.name} — tap to undo</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.swapButton} onPress={() => handleSwap(item)}>
            <Repeat size={12} color={colors.textMuted} />
            <Text style={styles.swapButtonText}>Pain / Joint-Safe Swap</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>TODAY'S SESSION</Text>
            <Text style={styles.title}>{goal.label}</Text>
          </View>
          <View style={styles.streakRow}>
            {offlinePreview ? (
              <View style={styles.offlineBadge}>
                <CloudOff size={13} color={colors.warn} />
                <Text style={styles.offlineBadgeText}>Offline Preview</Text>
              </View>
            ) : null}
            {progress.freezeTokens > 0 ? (
              <View style={styles.freezeBadge}>
                <Snowflake size={14} color={colors.info} />
                <Text style={styles.freezeText}>{progress.freezeTokens}</Text>
              </View>
            ) : null}
            <View style={styles.streakBadge}>
              <Flame size={16} color={colors.warn} />
              <Text style={styles.streakText}>{progress.currentStreak}d</Text>
            </View>
          </View>
        </View>

        {/* Active Aim Card */}
        <Card style={styles.aimCard}>
          <View style={styles.aimHeader}>
            <View style={styles.aimHeaderText}>
              <Text style={styles.aimLabel}>ACTIVE AIM</Text>
              <Text style={styles.aimName}>{goal.label}</Text>
            </View>
            <View
              style={[
                styles.rankBadge,
                { borderColor: playerRank.color, backgroundColor: withAlpha(playerRank.color, 0.14) },
              ]}
            >
              <Text style={[styles.rankText, { color: playerRank.color }]}>
                {playerRank.label}
              </Text>
            </View>
          </View>

          <View style={styles.aimMeta}>
            <Badge label={`Level ${level.level}`} tone="accent" small />
            <Badge label={`${progress.totalXp} XP`} tone="info" small />
            <Badge label={`${progress.currentStreak} day streak`} tone="warn" small />
            {profile.under18Mode ? <Badge label="Under-18 mode" tone="danger" small /> : null}
          </View>

          <ProgressBar value={level.xpIntoLevel / Math.max(1, level.xpForLevel)} />
          <Text style={styles.xpHint}>
            {Math.max(0, level.xpForLevel - level.xpIntoLevel)} XP to Level {level.level + 1} ·
            Rank {xpLevelToUserRank(level.level + 1).label}
          </Text>

          <PrimaryButton
            label={goalPending ? 'Checking connection…' : 'Change Aim'}
            tone="ghost"
            disabled={goalPending}
            onPress={() => setGoalSheetOpen(true)}
            icon={<Repeat size={15} color={colors.text} />}
          />
        </Card>

        {/* Assigned session */}
        <SectionTitle title="Your Assigned Session" subtitle="Planned for you — no manual setup" />
        <Card style={styles.workoutCard}>
          <View style={styles.workoutMeta}>
            <Badge label={`${assigned.all.length} exercises`} tone="info" small />
            <Badge label={`${totalXp} XP`} tone="accent" small />
            <Badge label={`${profile.sessionDurationMinutes} min`} small />
            <Badge label={`${profile.trainingDaysPerWeek} days/wk`} small />
          </View>

          {featured ? (
            <Pressable
              onPress={() => router.push(`/exercise/${featured.exercise.exercise_id}`)}
              style={({ pressed }) => [styles.featured, pressed && styles.pressed]}
            >
              <View style={styles.featuredText}>
                <Text style={styles.featuredLabel}>UP NEXT</Text>
                <Text style={styles.featuredName}>{featured.exercise.name}</Text>
                <Text style={styles.featuredMeta}>
                  {featured.targetSets} sets ×{' '}
                  {featured.targetReps ?? `${featured.targetHoldSeconds ?? 0}s hold`} ·{' '}
                  {TRACK_LABELS[featured.exercise.movement_pattern]}
                </Text>
                <View style={styles.featuredRankRow}>
                  <View
                    style={[
                      styles.assignedRank,
                      { borderColor: levelToRank(featured.exercise.level).color },
                    ]}
                  >
                    <Text
                      style={[
                        styles.assignedRankText,
                        { color: levelToRank(featured.exercise.level).color },
                      ]}
                    >
                      {levelToRank(featured.exercise.level).label}
                    </Text>
                  </View>
                  <Text style={styles.featuredMeta}>
                    {levelToRank(featured.exercise.level).title}
                  </Text>
                </View>
              </View>
              <ExerciseMannequin
                animation={featured.exercise.animation}
                exerciseId={featured.exercise.exercise_id}
                width={140}
                height={140}
                frozen
              />
            </Pressable>
          ) : null}

          {assigned.warmup.length > 0 ? (
            <>
              <View style={styles.blockHeader}>
                <Text style={styles.blockTitle}>MANDATORY WARM-UP</Text>
                <Text style={styles.blockHint}>Wrist prep for today's work</Text>
              </View>
              {assigned.warmup.map((item, index) => renderAssignedRow(item, index))}
            </>
          ) : null}

          {assigned.main.length > 0 ? (
            <>
              <View style={styles.blockHeader}>
                <Text style={styles.blockTitle}>MAIN WORK</Text>
                <Text style={styles.blockHint}>Lowest unmastered nodes on your path</Text>
              </View>
              {assigned.main.map((item, index) => renderAssignedRow(item, index))}
            </>
          ) : null}

          {assigned.all.length === 0 ? (
            <EmptyState
              title="Nothing assigned yet"
              message="Master more nodes on your Roadmap, or change your aim to unlock new work."
            />
          ) : null}

          {profile.parqHasRedFlag ? (
            <View style={styles.safetyNote}>
              <ShieldAlert size={15} color={colors.warn} />
              <Text style={styles.safetyText}>
                Medical clearance pending — high-intensity and inverted progressions are
                restricted.
              </Text>
            </View>
          ) : null}

          {resumable ? (
            <PrimaryButton
              label="Resume Session"
              tone="ghost"
              onPress={handleStart}
              icon={<Play size={18} color={colors.text} />}
            />
          ) : null}

          <PrimaryButton
            label="Start Calisthenics"
            onPress={handleStart}
            disabled={plan.main.length === 0 && plan.warmup.length === 0}
            icon={<Play size={18} color="#052E16" />}
          />
          <Text style={styles.ctaHint}>
            Warm-Up • {exerciseCount} {exerciseCount === 1 ? 'Exercise' : 'Exercises'} • ~
            {plan.estimatedMinutes} min • Cool-Down
          </Text>
        </Card>

        {/* Daily quests */}
        <SectionTitle title="Daily Quests" subtitle="Seeded from your ID and today's date" />
        <View style={styles.questGrid}>
          {quests.map((quest) =>
            quest.kind === 'steps' ? (
              <StepQuestCard key={quest.questId} quest={quest} />
            ) : (
              <Card key={quest.questId} style={styles.questCard}>
                <View style={styles.questHeaderRow}>
                  <View style={styles.questIcon}>
                    {quest.icon === 'flame' ? (
                      <Flame size={18} color={colors.warn} />
                    ) : quest.icon === 'target' ? (
                      <Target size={18} color={colors.info} />
                    ) : (
                      <Check size={18} color={colors.accent} />
                    )}
                  </View>
                  <View style={styles.questHeaderText}>
                    <Text style={styles.questTitle}>{quest.title}</Text>
                    <Text style={styles.questDesc}>{quest.detail}</Text>
                  </View>
                </View>
                <ProgressBar
                  value={Math.min(1, exerciseQuestProgress(quest, progress) / Math.max(1, quest.target))}
                  tint={colors.info}
                  height={8}
                />
                <View style={styles.questFooter}>
                  <Badge label={`+${quest.xpReward} XP`} tone="accent" small />
                  <Text style={styles.questTarget}>
                    {exerciseQuestProgress(quest, progress)}/{quest.target}
                  </Text>
                </View>
              </Card>
            )
          )}
        </View>

        <View style={styles.trendingRow}>
          <TrendingUp size={14} color={colors.textFaint} />
          <Text style={styles.trendingText}>
            Level {level.level} · Rank {playerRank.label} ·{' '}
            {Object.values(progress.exerciseProgress).filter((entry) => entry.mastered).length}{' '}
            exercises mastered
          </Text>
        </View>
      </ScrollView>

      {/* Offline notice — the new aim could not be assigned by the server */}
      <Modal
        visible={goalNoticeOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGoalNoticeOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setGoalNoticeOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.noticeIconRow}>
              <CloudOff size={18} color={colors.warn} />
              <Text style={styles.modalTitle}>Aim not changed</Text>
            </View>
            <Text style={styles.modalSubtitle}>{goalNotice.message}</Text>
            <Text style={styles.noticeDetail}>
              {goalNotice.detail ??
                'Your current aim and today\'s session are unchanged.'}
            </Text>
            <View style={styles.noticeActions}>
              <Pressable
                style={styles.noticeSecondary}
                onPress={() => setGoalNoticeOpen(false)}
              >
                <Text style={styles.noticeCancelText}>Not now</Text>
              </Pressable>
              <Pressable
                style={styles.noticePrimary}
                onPress={() => {
                  const goalId = pendingGoal;
                  setGoalNoticeOpen(false);
                  if (goalId) void applyGoal(goalId);
                }}
              >
                <Text style={styles.noticePrimaryText}>Retry</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Change Aim sheet */}
      <Modal
        visible={goalSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setGoalSheetOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setGoalSheetOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change your aim</Text>
              <Pressable onPress={() => setGoalSheetOpen(false)} hitSlop={12}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.modalSubtitle}>
              Today's session is recalculated immediately from the new aim.
            </Text>
            {GOALS.map((option) => {
              const active = option.id === profile.activeGoal;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.goalOption, active && styles.goalOptionActive]}
                  onPress={() => {
                    void applyGoal(option.id as GoalId);
                  }}
                >
                  <View style={styles.goalOptionText}>
                    <Text
                      style={[styles.goalOptionLabel, active && styles.goalOptionLabelActive]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.goalOptionDescription}>{option.description}</Text>
                  </View>
                  {active ? <Check size={18} color={colors.accent} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/**
 * How many sets of the quest's stretch exercise have been logged today.
 */
function exerciseQuestProgress(quest: DailyQuest, progress: ProgressState): number {
  if (!quest.exerciseId) return 0;
  const entry = progress.exerciseProgress[quest.exerciseId];
  if (!entry) return 0;
  return Math.min(quest.target, entry.timesCompleted);
}

/**
 * The step quest is driven by hardware-verified steps.
 *
 * It shows live progress, the distance covered, and a one-tap XP claim that
 * is idempotent (the same day can never be claimed twice).
 */
function StepQuestCard({ quest }: { quest: DailyQuest }) {
  const { steps, claimStepQuest, enableStepTracking, profile } = useAppState();
  const [claimed, setClaimed] = useState(false);

  const credited = steps.creditedSteps;
  const progress = Math.min(1, credited / Math.max(1, quest.target));
  const distance = formatDistance(steps.distanceKm, profile.unitPreference);
  const ready = credited >= quest.target && !steps.claimed && !claimed;

  const handleClaim = () => {
    const result = claimStepQuest(quest);
    if (result.claimed) setClaimed(true);
  };

  return (
    <Card style={styles.questCard}>
      <View style={styles.questHeaderRow}>
        <View style={styles.questIcon}>
          <Flame size={18} color={colors.warn} />
        </View>
        <View style={styles.questHeaderText}>
          <Text style={styles.questTitle}>{quest.title}</Text>
          <Text style={styles.questDesc}>{quest.detail}</Text>
        </View>
      </View>

      <ProgressBar value={progress} tint={colors.warn} height={10} />
      <View style={styles.questFooter}>
        <Text style={styles.questTarget}>
          {credited.toLocaleString()} / {quest.target.toLocaleString()} steps
        </Text>
        <Text style={styles.questDistance}>
          {distance.value} {distance.unit}
        </Text>
      </View>

      {steps.flagged ? (
        <View style={styles.flagNote}>
          <ShieldAlert size={13} color={colors.danger} />
          <Text style={styles.flagText}>
            An impossible step spike was rejected — those steps were not counted.
          </Text>
        </View>
      ) : null}

      {!steps.permitted ? (
        <View style={styles.flagNote}>
          <ShieldAlert size={13} color={colors.warn} />
          <Text style={styles.flagText}>
            {steps.available
              ? 'Step tracking is off — enable it to earn step XP.'
              : 'No hardware pedometer available here. Step XP is disabled.'}
          </Text>
        </View>
      ) : null}

      {credited > 15000 ? (
        <Text style={styles.capNote}>
          {credited.toLocaleString()} steps — only the first 15,000 earn XP.
        </Text>
      ) : null}

      <PrimaryButton
        label={
          steps.claimed || claimed
            ? 'Step XP claimed'
            : ready
              ? `Claim +${quest.xpReward} XP`
              : 'Enable step tracking'
        }
        tone={ready ? 'accent' : 'ghost'}
        onPress={ready ? handleClaim : () => void enableStepTracking()}
        disabled={steps.claimed || claimed}
        icon={
          steps.claimed || claimed ? (
            <Check size={16} color={colors.text} />
          ) : (
            <Flame size={16} color={ready ? '#052E16' : colors.text} />
          )
        }
      />
    </Card>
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
  headerText: {
    flex: 1,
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
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warnDim,
    borderColor: colors.warn,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  offlineBadgeText: {
    color: colors.warn,
    fontWeight: '800',
    fontSize: 12,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  freezeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.infoDim,
    borderColor: colors.info,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  freezeText: {
    color: colors.info,
    fontWeight: '800',
    fontSize: 13,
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
  aimCard: {
    gap: spacing.md,
  },
  aimHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aimHeaderText: {
    flex: 1,
  },
  aimLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  aimName: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    marginTop: 2,
  },
  rankBadge: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 20,
    fontWeight: '900',
  },
  aimMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  xpHint: {
    color: colors.textFaint,
    fontSize: 12,
  },
  workoutCard: {
    gap: spacing.lg,
  },
  workoutMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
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
  featuredRankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  featuredMeta: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  blockHeader: {
    gap: 2,
  },
  blockTitle: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  blockHint: {
    color: colors.textFaint,
    fontSize: 11,
  },
  assignedRow: {
    gap: 4,
  },
  assignedMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  assignedIndex: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignedIndexText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  assignedInfo: {
    flex: 1,
  },
  assignedName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  assignedMeta: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 2,
  },
  assignedMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  assignedRank: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  assignedRankText: {
    fontSize: 11,
    fontWeight: '900',
  },
  swapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  swapButtonText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  swapNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.infoDim,
  },
  swapNoteText: {
    color: colors.info,
    fontSize: 11,
    fontWeight: '600',
  },
  safetyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warnDim,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  safetyText: {
    color: colors.warn,
    fontSize: 12,
    flex: 1,
    lineHeight: 17,
  },
  ctaHint: {
    color: colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
    marginTop: -spacing.sm,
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
  questHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  questHeaderText: {
    flex: 1,
  },
  questDistance: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  flagNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  flagText: {
    color: colors.textMuted,
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
  capNote: {
    color: colors.textFaint,
    fontSize: 11,
  },
  questTarget: {
    color: colors.textFaint,
    fontSize: 12,
    fontWeight: '600',
  },
  trendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.lg,
    justifyContent: 'center',
  },
  trendingText: {
    color: colors.textFaint,
    fontSize: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: spacing.sm,
    lineHeight: 17,
  },
  goalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  goalOptionActive: {
    borderColor: colors.accent,
  },
  goalOptionText: {
    flex: 1,
  },
  goalOptionLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  goalOptionLabelActive: {
    color: colors.accent,
  },
  noticeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noticeDetail: {
    color: colors.textFaint,
    fontSize: 12,
    lineHeight: 17,
  },
  noticeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  noticeSecondary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noticeCancelText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  noticePrimary: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  noticePrimaryText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  goalOptionDescription: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 2,
  },
});
