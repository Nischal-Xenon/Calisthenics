import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  BellOff,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Dumbbell,
  Footprints,
  HeartPulse,
  History,
  LogOut,
  Minus,
  Pencil,
  Plus,
  Ruler,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Trophy,
} from 'lucide-react-native';

import { ExerciseBadge } from '../../src/components/ExerciseBadge';
import { StrideCalibrationModal } from '../../src/components/StrideCalibrationModal';
import { Badge, Card, Chip, PrimaryButton, ProgressBar, SectionTitle } from '../../src/components/ui';
import { CONTRAINDICATION_TAGS, EQUIPMENT_OPTIONS, getActiveExercises } from '../../src/data/exercises';
import { getAllBadgeDefinitions, withAlpha } from '../../src/lib/badges';
import {
  cancelTrainingReminders,
  defaultReminderSettings,
  ensureNotificationPermission,
  readReminderSettings,
  type ReminderSettings,
  reminderWeekdays,
  scheduleTrainingReminders,
  writeReminderSettings,
} from '../../src/lib/reminders';
import {
  GOALS,
  GoalId,
  getGoal,
  levelFromXp,
  xpToNextLevel,
} from '../../src/lib/progress';
import {
  RANK_FILTERS,
  RankFilter,
  rankColorForLetter,
  xpLevelToUserRank,
} from '../../src/lib/ranks';
import { formatDistance } from '../../src/lib/steps';
import { formatDuration } from '../../src/data/cooldown';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

const MAX_SHOWCASE = 6;

/** Expo weekday numbering: 1 = Sunday … 7 = Saturday. */
const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Sun',
  2: 'Mon',
  3: 'Tue',
  4: 'Wed',
  5: 'Thu',
  6: 'Fri',
  7: 'Sat',
};

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    profile,
    progress,
    updateProfile,
    toggleShowcase,
    resetProgress,
    signOut,
    localPreview,
    email,
    steps,
    enableStepTracking,
    setCalibratedStepLength,
  } = useAppState();
  const [editingShowcase, setEditingShowcase] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  const [reminders, setReminders] = useState<ReminderSettings>(defaultReminderSettings);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void readReminderSettings().then((settings) => {
      if (active) setReminders(settings);
    });
    return () => {
      active = false;
    };
  }, []);

  const reminderDays = useMemo(
    () => reminderWeekdays(profile.trainingDaysPerWeek),
    [profile.trainingDaysPerWeek]
  );
  const reminderDayNames = useMemo(
    () =>
      reminderDays
        .map((weekday) => WEEKDAY_NAMES[weekday] ?? '')
        .filter(Boolean)
        .join(', '),
    [reminderDays]
  );

  const persistReminders = async (next: ReminderSettings) => {
    setReminders(next);
    await writeReminderSettings(next);
  };

  const toggleReminders = async () => {
    if (reminderBusy) return;
    setReminderBusy(true);
    setReminderNotice(null);

    if (reminders.enabled) {
      await cancelTrainingReminders();
      await persistReminders({ ...reminders, enabled: false });
      setReminderBusy(false);
      return;
    }

    const permitted = await ensureNotificationPermission();
    if (!permitted) {
      setReminderNotice(
        'Notifications are blocked. Enable them in system settings to get reminders.'
      );
      setReminderBusy(false);
      return;
    }

    const result = await scheduleTrainingReminders(reminders, profile.trainingDaysPerWeek);
    if (result.ok) {
      await persistReminders({ ...reminders, enabled: true });
      setReminderNotice(
        `Reminders on for ${result.scheduled} day${result.scheduled === 1 ? '' : 's'} a week at ${formatTime(
          reminders.hour,
          reminders.minute
        )}.`
      );
    } else {
      setReminderNotice(result.message);
    }
    setReminderBusy(false);
  };

  const changeReminderTime = async (deltaMinutes: number) => {
    const total = (reminders.hour * 60 + reminders.minute + deltaMinutes + 1440) % 1440;
    const next: ReminderSettings = {
      ...reminders,
      hour: Math.floor(total / 60),
      minute: total % 60,
    };
    await persistReminders(next);
    if (next.enabled) {
      await scheduleTrainingReminders(next, profile.trainingDaysPerWeek);
    }
  };

  const level = useMemo(() => levelFromXp(progress.totalXp), [progress.totalXp]);
  const stepDistance = useMemo(
    () => formatDistance(steps.distanceKm, profile.unitPreference),
    [steps.distanceKm, profile.unitPreference]
  );
  const playerRank = useMemo(() => xpLevelToUserRank(level.level), [level.level]);
  const [rankFilter, setRankFilter] = useState<RankFilter>('All');
  const levelProgress = level.xpToNext > 0 ? level.xpIntoLevel / level.xpToNext : 0;

  const allBadges = useMemo(() => getAllBadgeDefinitions(), []);
  const earnedBadgeIds = useMemo(() => Object.keys(progress.badges), [progress.badges]);
  const earnedBadges = useMemo(
    () => allBadges.filter((badge) => earnedBadgeIds.includes(badge.badgeId)),
    [allBadges, earnedBadgeIds]
  );
  const lockedBadges = useMemo(
    () => allBadges.filter((badge) => !earnedBadgeIds.includes(badge.badgeId)),
    [allBadges, earnedBadgeIds]
  );

  const visibleEarnedBadges = useMemo(
    () =>
      rankFilter === 'All'
        ? earnedBadges
        : earnedBadges.filter((badge) => badge.rank.letter === rankFilter),
    [earnedBadges, rankFilter]
  );
  const visibleLockedBadges = useMemo(
    () =>
      rankFilter === 'All'
        ? lockedBadges
        : lockedBadges.filter((badge) => badge.rank.letter === rankFilter),
    [lockedBadges, rankFilter]
  );

  const showcase = useMemo(
    () =>
      profile.showcasedBadgeIds
        .map((id) => allBadges.find((badge) => badge.badgeId === id))
        .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge)),
    [profile.showcasedBadgeIds, allBadges]
  );

  const masteredCount = useMemo(
    () =>
      Object.values(progress.exerciseProgress).filter((entry) => entry.mastered).length,
    [progress.exerciseProgress]
  );

  const historySummary = useMemo(() => {
    const sessions = progress.sessions;
    return {
      workouts: sessions.filter((session) => session.completed).length,
      sets: sessions.reduce((sum, session) => sum + (session.sets ?? 0), 0),
      reps: sessions.reduce((sum, session) => sum + (session.reps ?? 0), 0),
      holdSeconds: sessions.reduce((sum, session) => sum + (session.holdSeconds ?? 0), 0),
    };
  }, [progress.sessions]);

  const toggleGoal = (goalId: GoalId) => {
    if (goalId === profile.activeGoal) return;
    updateProfile({ activeGoal: goalId });
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ---------------- Identity ---------------- */}
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile.displayName || 'A').trim().charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.rankEmblem}>
            <View
              style={[
                styles.rankEmblemInner,
                { borderColor: playerRank.color, backgroundColor: withAlpha(playerRank.color, 0.14) },
              ]}
            >
              <Text style={[styles.rankEmblemText, { color: playerRank.color }]}>
                {playerRank.label}
              </Text>
            </View>
            <Text style={styles.rankEmblemCaption}>{playerRank.title}</Text>
          </View>
          <View style={styles.identityText}>
            <Text style={styles.name}>{profile.displayName || 'Athlete'}</Text>
            <Text style={styles.handle}>
              {email ?? (localPreview ? 'Offline preview' : 'Signed out')}
            </Text>
            <View style={styles.badgeRow}>
              <Badge label={`LEVEL ${level.level}`} tone="accent" />
            </View>
          </View>
        </View>

        {profile.under18Mode ? (
          <View style={styles.safetyStrip}>
            <ShieldAlert size={16} color={colors.warn} />
            <Text style={styles.safetyText}>
              Under-18 safety mode active — conservative sets, reps and holds only.
            </Text>
          </View>
        ) : null}

        {/* ---------------- Stats ---------------- */}
        <SectionTitle title="Progress" subtitle="XP is earned by logging real work." />
        <Card style={styles.card}>
          <View style={styles.statRow}>
            <Stat label="Total XP" value={String(progress.totalXp)} />
            <Stat label="Mastered" value={`${masteredCount}/${getActiveExercises().length}`} />
            <Stat label="Streak" value={`${progress.currentStreak}d`} />
            <Stat
              label="Freezes"
              value={String(progress.freezeTokens)}
            />
            <Stat label="Badges" value={String(earnedBadges.length)} />
          </View>
          <View style={styles.levelBlock}>
            <View style={styles.levelRow}>
              <Text style={styles.levelLabel}>Level {level.level} → {level.level + 1}</Text>
              <Text style={styles.levelValue}>
                {level.xpIntoLevel} / {level.xpToNext} XP
              </Text>
            </View>
            <ProgressBar value={levelProgress} />
            <Text style={styles.levelHint}>
              Next level needs {xpToNextLevel(level.level + 1)} XP to complete.
            </Text>
          </View>
        </Card>

        {/* ---------------- Showcase ---------------- */}
        <SectionTitle
          title="Featured Showcase"
          subtitle={`Pin up to ${MAX_SHOWCASE} of your medals.`}
          action={
            <Pressable
              accessibilityRole="button"
              onPress={() => setEditingShowcase(true)}
              style={styles.editButton}
            >
              <Pencil size={14} color={colors.accent} />
              <Text style={styles.editText}>Edit</Text>
            </Pressable>
          }
        />
        <Card style={styles.card}>
          {showcase.length === 0 ? (
            <View style={styles.emptyShowcase}>
              <Sparkles size={20} color={colors.textFaint} />
              <Text style={styles.emptyShowcaseText}>
                Nothing pinned yet. Earn a badge, then pin it to your shelf.
              </Text>
            </View>
          ) : (
            <View style={styles.shelf}>
              {showcase.map((badge) => (
                <View key={badge.badgeId} style={styles.shelfItem}>
                  <ExerciseBadge badge={badge} size={78} />
                  <Text numberOfLines={1} style={styles.shelfLabel}>
                    {badge.exerciseName}
                  </Text>
                  <Text style={[styles.shelfRank, { color: badge.rank.color }]}>
                    {badge.rank.label} · {badge.rank.title}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Card>

        {/* ---------------- Trophy case ---------------- */}
        <SectionTitle
          title="Trophy Case"
          subtitle={`${earnedBadges.length} of ${allBadges.length} medals earned.`}
        />
        <View style={styles.filterRow}>
          {RANK_FILTERS.map((filter) => {
            const active = rankFilter === filter;
            const tint =
              filter === 'All'
                ? colors.accent
                : rankColorForLetter(filter) ?? colors.textMuted;
            return (
              <Pressable
                key={filter}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setRankFilter(filter)}
                style={[
                  styles.filterChip,
                  active && { borderColor: tint, backgroundColor: withAlpha(tint, 0.14) },
                ]}
              >
                <Text style={[styles.filterChipText, active && { color: tint }]}>
                  {filter}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Card style={styles.card}>
          {visibleEarnedBadges.length === 0 ? (
            <View style={styles.emptyShowcase}>
              <Trophy size={20} color={colors.textFaint} />
              <Text style={styles.emptyShowcaseText}>
                Your first medal arrives when you log a full mastery set.
              </Text>
            </View>
          ) : (
            <View style={styles.trophyGrid}>
              {visibleEarnedBadges.map((badge) => (
                <View key={badge.badgeId} style={styles.trophyItem}>
                  <ExerciseBadge badge={badge} size={72} />
                  <Text numberOfLines={1} style={styles.trophyLabel}>
                    {badge.exerciseName}
                  </Text>
                  <Text style={styles.trophyDate}>
                    {new Date(progress.badges[badge.badgeId]?.unlockedAt ?? Date.now())
                      .toLocaleDateString()
                      .slice(0, 10)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Card>

        {visibleLockedBadges.length > 0 ? (
          <>
            <SectionTitle
              title="Locked Medals"
              subtitle="Master the movement to unlock its collectible."
            />
            <Card style={styles.card}>
              <View style={styles.trophyGrid}>
                {visibleLockedBadges.map((badge) => (
                  <View key={badge.badgeId} style={styles.trophyItem}>
                    <ExerciseBadge badge={badge} size={72} locked />
                    <Text numberOfLines={1} style={styles.trophyLabel}>
                      {badge.exerciseName}
                    </Text>
                    <Text style={styles.trophyDate}>{badge.rank.label}</Text>
                  </View>
                ))}
              </View>
            </Card>
          </>
        ) : null}

        {/* ---------------- Aim ---------------- */}
        <SectionTitle title="Active Aim" subtitle="Changing this re-assigns today's session." />
        <Card style={styles.card}>
          <View style={styles.goalWrap}>
            {GOALS.map((goal) => (
              <Chip
                key={goal.id}
                label={goal.label}
                selected={profile.activeGoal === goal.id}
                onPress={() => toggleGoal(goal.id)}
                tone="accent"
              />
            ))}
          </View>
          <Text style={styles.helpText}>{getGoal(profile.activeGoal).description}</Text>
          {profile.secondaryGoals.length > 0 ? (
            <View style={styles.secondaryRow}>
              <Text style={styles.secondaryLabel}>Secondary:</Text>
              {profile.secondaryGoals.map((id) => (
                <Badge key={id} label={getGoal(id).label} tone="info" small />
              ))}
            </View>
          ) : null}
        </Card>

        {/* ---------------- Equipment ---------------- */}
        <SectionTitle title="Equipment" subtitle="Exercises you do not have gear for stay hidden." />
        <Card style={styles.card}>
          <View style={styles.goalWrap}>
            {EQUIPMENT_OPTIONS.map((item) => {
              const active = profile.equipment.includes(item);
              return (
                <Pressable
                  key={item}
                  onPress={() =>
                    updateProfile({
                      equipment: active
                        ? profile.equipment.filter((value) => value !== item)
                        : [...profile.equipment, item],
                    })
                  }
                  style={[styles.equipChip, active && styles.equipChipActive]}
                >
                  {active ? <Check size={12} color={colors.accent} /> : null}
                  <Text style={[styles.equipText, active && styles.equipTextActive]}>
                    {item.replace(/_/g, ' ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* ---------------- Limitations ---------------- */}
        <SectionTitle
          title="Pain & Limitations"
          subtitle="Tagged areas swap in joint-friendly alternatives."
        />
        <Card style={styles.card}>
          <View style={styles.goalWrap}>
            {CONTRAINDICATION_TAGS.map((tag) => {
              const active = profile.activePainTags.includes(tag);
              return (
                <Pressable
                  key={tag}
                  onPress={() =>
                    updateProfile({
                      activePainTags: active
                        ? profile.activePainTags.filter((value) => value !== tag)
                        : [...profile.activePainTags, tag],
                    })
                  }
                  style={[styles.equipChip, active && styles.equipChipDanger]}
                >
                  {active ? <Check size={12} color={colors.danger} /> : null}
                  <Text style={[styles.equipText, active && styles.equipTextDanger]}>
                    {tag.replace(/_/g, ' ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* ---------------- Readiness ---------------- */}
        <SectionTitle title="Readiness" />
        <Card style={styles.card}>
          <View style={styles.readinessRow}>
            <HeartPulse
              size={18}
              color={profile.parQPlusCompleted ? colors.accent : colors.textFaint}
            />
            <View style={styles.readinessText}>
              <Text style={styles.readinessTitle}>
                {profile.parQPlusCompleted ? 'PAR-Q+ completed' : 'PAR-Q+ not completed'}
              </Text>
              <Text style={styles.helpText}>
                {profile.parQPlusCompletedAt
                  ? `Last screened ${profile.parQPlusCompletedAt.slice(0, 10)}`
                  : 'Complete the questionnaire in onboarding for safety scoring.'}
              </Text>
            </View>
            {profile.parQPlusCompleted ? (
              <Badge label="READY" tone="accent" small />
            ) : (
              <Badge label="PENDING" tone="warn" small />
            )}
          </View>
          {profile.parqHasRedFlag ? (
            <View style={styles.redFlagRow}>
              <ShieldAlert size={16} color={colors.danger} />
              <Text style={styles.redFlagText}>
                Medical clearance required before advanced or inverted progressions.
              </Text>
            </View>
          ) : null}
        </Card>

        {/* ---------------- Steps & distance ---------------- */}
        <SectionTitle
          title="Steps & Distance"
          subtitle="Hardware-verified steps feed the daily step quest."
        />
        <Card style={styles.card}>
          <View style={styles.readinessRow}>
            <Footprints size={18} color={steps.permitted ? colors.accent : colors.textFaint} />
            <View style={styles.readinessText}>
              <Text style={styles.readinessTitle}>
                {steps.steps.toLocaleString()} steps today
              </Text>
              <Text style={styles.helpText}>
                {stepDistance.value} {stepDistance.unit} ·{' '}
                {steps.permitted
                  ? 'Tracking with the hardware pedometer'
                  : steps.available
                    ? 'Permission not granted yet'
                    : 'No hardware pedometer available'}
                {steps.flagged ? ' · flagged reading rejected' : ''}
              </Text>
            </View>
            {steps.permitted ? (
              <Badge label="LIVE" tone="accent" small />
            ) : (
              <Badge label="OFF" tone="warn" small />
            )}
          </View>

          <View style={styles.readinessRow}>
            <Snowflake size={18} color={progress.freezeTokens > 0 ? colors.info : colors.textFaint} />
            <View style={styles.readinessText}>
              <Text style={styles.readinessTitle}>
                {progress.freezeTokens} streak freeze
                {progress.freezeTokens === 1 ? '' : 's'}
              </Text>
              <Text style={styles.helpText}>
                A freeze is used automatically if you miss exactly one day. You earn one
                every 7 active days, up to 2.
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setCalibrationOpen(true)}
            style={styles.linkRow}
          >
            <Ruler size={18} color={colors.textMuted} />
            <Text style={styles.linkText}>
              Calibrate my stride
              {profile.calibratedStepLengthCm
                ? ` (${profile.calibratedStepLengthCm.toFixed(1)} cm)`
                : ''}
            </Text>
            <Text style={styles.linkChevron}>›</Text>
          </Pressable>

          {!steps.permitted ? (
            <PrimaryButton
              label="Enable step tracking"
              tone="ghost"
              onPress={() => void enableStepTracking()}
            />
          ) : null}
        </Card>

        {/* ---------------- History & PRs ---------------- */}
        <SectionTitle
          title="History & PRs"
          subtitle="Your local workout log and personal bests."
        />
        <Card style={styles.card}>
          <View style={styles.historyGrid}>
            <View style={styles.historyStat}>
              <Text style={styles.historyValue}>{historySummary.workouts}</Text>
              <Text style={styles.historyLabel}>Workouts</Text>
            </View>
            <View style={styles.historyStat}>
              <Text style={styles.historyValue}>{historySummary.sets.toLocaleString()}</Text>
              <Text style={styles.historyLabel}>Sets logged</Text>
            </View>
            <View style={styles.historyStat}>
              <Text style={styles.historyValue}>{historySummary.reps.toLocaleString()}</Text>
              <Text style={styles.historyLabel}>Reps</Text>
            </View>
            <View style={styles.historyStat}>
              <Text style={styles.historyValue}>
                {formatDuration(historySummary.holdSeconds)}
              </Text>
              <Text style={styles.historyLabel}>Hold time</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/history')}
            style={styles.linkRow}
          >
            <History size={18} color={colors.info} />
            <Text style={styles.linkText}>View full history & personal records</Text>
            <ChevronRight size={16} color={colors.textFaint} />
          </Pressable>
        </Card>

        {/* ---------------- Training reminders ---------------- */}
        <SectionTitle
          title="Training Reminders"
          subtitle={`${profile.trainingDaysPerWeek} day plan · ${reminderDayNames}`}
        />
        <Card style={styles.card}>
          <View style={styles.readinessRow}>
            {reminders.enabled ? (
              <Bell size={18} color={colors.accent} />
            ) : (
              <BellOff size={18} color={colors.textFaint} />
            )}
            <View style={styles.readinessText}>
              <Text style={styles.readinessTitle}>
                {reminders.enabled ? 'Reminders on' : 'Reminders off'}
              </Text>
              <Text style={styles.helpText}>
                Local notifications only — no server and no push tokens.
              </Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: reminders.enabled }}
              accessibilityLabel="Toggle training reminders"
              disabled={reminderBusy}
              onPress={() => void toggleReminders()}
              style={[
                styles.toggle,
                reminders.enabled && styles.toggleOn,
                reminderBusy && styles.toggleBusy,
              ]}
            >
              <View style={[styles.toggleKnob, reminders.enabled && styles.toggleKnobOn]} />
            </Pressable>
          </View>

          <View style={styles.timeRow}>
            <View style={styles.timeLabelWrap}>
              <Clock size={16} color={colors.textMuted} />
              <Text style={styles.timeLabel}>Reminder time</Text>
            </View>
            <View style={styles.timeStepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Earlier by 1 hour"
                onPress={() => void changeReminderTime(-60)}
                style={styles.stepperBtn}
              >
                <Minus size={16} color={colors.textMuted} />
              </Pressable>
              <Text style={styles.timeValue}>{formatTime(reminders.hour, reminders.minute)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Later by 1 hour"
                onPress={() => void changeReminderTime(60)}
                style={styles.stepperBtn}
              >
                <Plus size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>

          <View style={styles.timeRow}>
            <Text style={styles.helpText}>Fine tune</Text>
            <View style={styles.timeStepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Earlier by 15 minutes"
                onPress={() => void changeReminderTime(-15)}
                style={styles.stepperBtn}
              >
                <Text style={styles.stepperText}>−15m</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Later by 15 minutes"
                onPress={() => void changeReminderTime(15)}
                style={styles.stepperBtn}
              >
                <Text style={styles.stepperText}>+15m</Text>
              </Pressable>
            </View>
          </View>

          {reminderNotice ? (
            <Text style={styles.reminderNotice}>{reminderNotice}</Text>
          ) : null}
        </Card>

        {/* ---------------- More ---------------- */}
        <SectionTitle title="More" />
        <Card style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/leaderboard')}
            style={styles.linkRow}
          >
            <Trophy size={18} color={colors.warn} />
            <Text style={styles.linkText}>Leaderboards & friends</Text>
            <Text style={styles.linkChevron}>›</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/library')}
            style={styles.linkRow}
          >
            <BookOpen size={18} color={colors.textMuted} />
            <Text style={styles.linkText}>Exercise form reference</Text>
            <Text style={styles.linkChevron}>›</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={resetProgress}
            style={styles.linkRow}
          >
            <Dumbbell size={18} color={colors.warn} />
            <Text style={styles.linkText}>Reset all progress</Text>
            <Text style={styles.linkChevron}>›</Text>
          </Pressable>
          <PrimaryButton
            label={localPreview ? 'Exit Local Preview / Sign Out' : 'Sign out'}
            tone="danger"
            icon={<LogOut size={16} color={colors.danger} />}
            onPress={() => {
              void signOut();
            }}
          />
        </Card>
      </ScrollView>

      <StrideCalibrationModal
        visible={calibrationOpen}
        onClose={() => setCalibrationOpen(false)}
        onSave={(cm) => setCalibratedStepLength(cm)}
        heightCm={profile.heightCm}
        sex={
          profile.sex === 'male' || profile.sex === 'female'
            ? profile.sex
            : profile.sex === null
              ? null
              : 'neutral'
        }
        currentCalibrationCm={profile.calibratedStepLengthCm}
      />

      {/* ---------------- Showcase editor ---------------- */}
      <Modal visible={editingShowcase} animationType="slide" transparent onRequestClose={() => setEditingShowcase(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Edit Showcase</Text>
                <Text style={styles.modalSubtitle}>
                  {profile.showcasedBadgeIds.length}/{MAX_SHOWCASE} pinned
                </Text>
              </View>
              <Pressable onPress={() => setEditingShowcase(false)}>
                <Text style={styles.modalClose}>Done</Text>
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {earnedBadges.length === 0 ? (
                <Text style={styles.helpText}>
                  No badges earned yet. Log a full mastery set to collect your first medal.
                </Text>
              ) : (
                <View style={styles.trophyGrid}>
                  {earnedBadges.map((badge) => {
                    const pinned = profile.showcasedBadgeIds.includes(badge.badgeId);
                    return (
                      <Pressable
                        key={badge.badgeId}
                        onPress={() => toggleShowcase(badge.badgeId)}
                        style={[styles.trophyItem, pinned && styles.trophyItemPinned]}
                      >
                        <ExerciseBadge badge={badge} size={72} />
                        <Text numberOfLines={1} style={styles.trophyLabel}>
                          {badge.exerciseName}
                        </Text>
                        <Text style={[styles.trophyDate, pinned && styles.trophyDatePinned]}>
                          {pinned ? 'PINNED' : badge.rank.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentDim,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.accent, fontSize: 26, fontWeight: '800' },
  rankEmblem: {
    alignItems: 'center',
    gap: 4,
  },
  rankEmblemInner: {
    width: 58,
    height: 58,
    borderRadius: radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankEmblemText: {
    fontSize: 24,
    fontWeight: '900',
  },
  rankEmblemCaption: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '700',
  },
  identityText: { flex: 1, gap: 4 },
  name: { color: colors.text, fontSize: 22, fontWeight: '800' },
  handle: { color: colors.textFaint, fontSize: 13 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 },
  safetyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warnDim,
  },
  safetyText: { color: colors.warn, fontSize: 12, flex: 1, lineHeight: 17 },
  card: { gap: spacing.md },
  statRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { color: colors.text, fontSize: 19, fontWeight: '800' },
  statLabel: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  levelBlock: { gap: spacing.sm },
  levelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  levelLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  levelValue: { color: colors.textFaint, fontSize: 12 },
  levelHint: { color: colors.textFaint, fontSize: 11 },
  editButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  editText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  shelfItem: { width: 84, alignItems: 'center', gap: 4 },
  shelfRank: {
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  filterChip: {
    minWidth: 42,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '800',
  },
  shelfLabel: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
  emptyShowcase: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  emptyShowcaseText: {
    color: colors.textFaint,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  trophyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  trophyItem: {
    width: 84,
    alignItems: 'center',
    gap: 3,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  trophyItemPinned: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  trophyLabel: { color: colors.textMuted, fontSize: 10, textAlign: 'center' },
  trophyDate: { color: colors.textFaint, fontSize: 9 },
  trophyDatePinned: { color: colors.accent, fontWeight: '800' },
  goalWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  helpText: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  secondaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  secondaryLabel: { color: colors.textFaint, fontSize: 12 },
  equipChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
    marginRight: spacing.sm,
    marginBottom: spacing.sm,
  },
  equipChipActive: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  equipChipDanger: { borderColor: colors.danger, backgroundColor: colors.dangerDim },
  equipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  equipTextActive: { color: colors.accent },
  equipTextDanger: { color: colors.danger },
  readinessRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  readinessText: { flex: 1, gap: 2 },
  readinessTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  redFlagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.dangerDim,
  },
  redFlagText: { color: colors.danger, fontSize: 12, flex: 1, lineHeight: 17 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  linkText: { color: colors.text, fontSize: 14, flex: 1 },
  linkChevron: { color: colors.textFaint, fontSize: 20 },
  historyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.md,
  },
  historyStat: { width: '48%' },
  historyValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  historyLabel: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  toggle: {
    width: 46,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
    padding: 2,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
  toggleBusy: { opacity: 0.6 },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.textFaint,
  },
  toggleKnobOn: { backgroundColor: colors.accent, alignSelf: 'flex-end' },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  timeLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  timeLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
  timeStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperBtn: {
    minWidth: 34,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  stepperText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  timeValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    minWidth: 62,
    textAlign: 'center',
  },
  reminderNotice: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: '80%',
    gap: spacing.md,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  modalSubtitle: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  modalClose: { color: colors.accent, fontSize: 15, fontWeight: '700' },
});
