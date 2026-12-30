import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Crown,
  Globe,
  MapPin,
  RefreshCw,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';

import { ExerciseBadge } from '../../src/components/ExerciseBadge';
import { Badge, Card, EmptyState, PrimaryButton, SectionTitle } from '../../src/components/ui';
import { getBadgeById } from '../../src/lib/badges';
import {
  FriendRequest,
  LeaderboardRow,
  LeaderboardScope,
  LeaderboardWindow,
  ensureFriendCode,
  fetchLeaderboard,
  fetchPendingRequests,
  readLeaderboardCache,
  respondToFriendRequest,
  sendFriendRequest,
} from '../../src/lib/leaderboard';
import { levelFromXp } from '../../src/lib/progress';
import { xpLevelToUserRank } from '../../src/lib/ranks';
import { useAppState } from '../../src/state/AppState';
import { colors, radius, spacing } from '../../src/theme';

const SCOPES: { id: LeaderboardScope; label: string; icon: typeof Globe }[] = [
  { id: 'global', label: 'Global', icon: Globe },
  { id: 'national', label: 'National', icon: MapPin },
  { id: 'friends', label: 'Friends', icon: Users },
];

const WINDOWS: { id: LeaderboardWindow; label: string }[] = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'all_time', label: 'All-Time' },
];

/**
 * The leaderboard is a public, read-only view.
 *
 * It never exposes email, age, height, weight, PAR-Q+ answers or
 * under-18 mode — the server-side RPC only returns the public columns and
 * this screen only renders those.
 */
export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const { profile, userId, localPreview, supabaseAvailable, updateProfile } = useAppState();

  const [scope, setScope] = useState<LeaderboardScope>('global');
  const [window, setWindow] = useState<LeaderboardWindow>('weekly');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const [selected, setSelected] = useState<LeaderboardRow | null>(null);

  // Friends flow ------------------------------------------------------
  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeMessage, setCodeMessage] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [requests, setRequests] = useState<FriendRequest[]>([]);

  const offline = localPreview || !supabaseAvailable;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (offline) {
      // Offline / local preview: show the last cached snapshot if there is one.
      const snapshot = await readLeaderboardCache();
      setRows(snapshot);
      setCached(snapshot.length > 0);
      setLoading(false);
      return;
    }

    const result = await fetchLeaderboard({
      scope,
      window,
      countryCode: profile.countryCode,
      userId,
    });

    setRows(result.rows);
    setCached(result.cached === true);
    if (result.error) setError(result.error);
    setLoading(false);
  }, [offline, scope, window, profile.countryCode, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (offline || !userId) return;
    void (async () => {
      const result = await ensureFriendCode(userId, profile.friendCode);
      if (result.code) {
        setFriendCode(result.code);
        // The server code is authoritative — keep the local profile in sync.
        if (result.code !== profile.friendCode) {
          updateProfile({ friendCode: result.code });
        }
      }
      const pending = await fetchPendingRequests(userId);
      setRequests(pending.requests);
    })();
  }, [offline, userId, profile.friendCode, updateProfile]);

  const handleAddFriend = useCallback(async () => {
    if (!userId) return;
    setCodeMessage(null);
    setCodeError(null);
    const result = await sendFriendRequest(userId, codeInput);
    if (result.ok) {
      setCodeMessage('Friend request sent.');
      setCodeInput('');
    } else {
      setCodeError(result.error ?? 'Could not send the request.');
    }
  }, [userId, codeInput]);

  const handleRespond = useCallback(
    async (requestId: string, accept: boolean) => {
      await respondToFriendRequest(requestId, accept);
      const pending = userId ? await fetchPendingRequests(userId) : { requests: [] };
      setRequests(pending.requests);
    },
    [userId]
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>LEADERBOARDS</Text>
            <Text style={styles.title}>Rankings</Text>
          </View>
          <Pressable
            onPress={() => void load()}
            style={styles.refreshButton}
            accessibilityRole="button"
            accessibilityLabel="Refresh leaderboard"
          >
            <RefreshCw size={16} color={colors.textMuted} />
          </Pressable>
        </View>

        {/* Scope filter */}
        <View style={styles.filterRow}>
          {SCOPES.map((option) => {
            const active = scope === option.id;
            const Icon = option.icon;
            return (
              <Pressable
                key={option.id}
                onPress={() => setScope(option.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Icon size={14} color={active ? colors.accent : colors.textMuted} />
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Window filter */}
        <View style={styles.filterRow}>
          {WINDOWS.map((option) => {
            const active = window === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => setWindow(option.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {scope === 'national' && !profile.countryCode ? (
          <View style={styles.noteRow}>
            <MapPin size={14} color={colors.warn} />
            <Text style={styles.noteText}>
              Set your country in your profile to see the national board.
            </Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.noteText}>Loading rankings…</Text>
          </View>
        ) : offline ? (
          cached ? (
            <View style={styles.rows}>
              <View style={styles.noteRow}>
                <Globe size={14} color={colors.info} />
                <Text style={styles.noteText}>
                  Offline — showing the last saved snapshot. Pull a connection to refresh.
                </Text>
              </View>
              {rows.map((row) => (
                <Pressable
                  key={row.user_id}
                  onPress={() => setSelected(row)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
                  accessibilityRole="button"
                >
                  <View style={styles.rankColumn}>
                    <Text style={styles.rankPosition}>{row.rank_position}</Text>
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {row.display_name}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {row.country_code ? `${row.country_code} · ` : ''}
                      {row.score.toLocaleString()} XP
                    </Text>
                  </View>
                  <Badge label={`#${row.rank_position}`} tone="neutral" small />
                </Pressable>
              ))}
            </View>
          ) : (
            <EmptyState
              title="Leaderboards need a connection"
              message="Sign in to Supabase to see global, national and friends rankings. Your training data still works offline."
            />
          )
        ) : error ? (
          <Card style={styles.card}>
            <Text style={styles.errorText}>{error}</Text>
            <PrimaryButton label="Try again" tone="ghost" onPress={() => void load()} />
          </Card>
        ) : rows.length === 0 ? (
          <EmptyState
            title={scope === 'friends' ? 'No friends yet' : 'No athletes ranked yet'}
            message={
              scope === 'friends'
                ? 'Share your friend code and add an athlete to build your board.'
                : 'Complete a session to claim the first spot on the board.'
            }
          />
        ) : (
          <View style={styles.rows}>
            {rows.map((row) => {
              const isMe = row.user_id === userId;
              return (
                <Pressable
                  key={row.user_id}
                  onPress={() => setSelected(row)}
                  style={({ pressed }) => [
                    styles.row,
                    isMe && styles.rowSelf,
                    pressed && { opacity: 0.75 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.display_name}, rank ${row.rank_position}`}
                >
                  <View style={styles.rankColumn}>
                    {row.rank_position === 1 ? (
                      <Crown size={18} color={colors.warn} />
                    ) : (
                      <Text style={styles.rankPosition}>{row.rank_position}</Text>
                    )}
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {row.display_name}
                      {isMe ? ' (you)' : ''}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {row.country_code ? `${row.country_code} · ` : ''}
                      {row.score.toLocaleString()} XP
                    </Text>
                  </View>
                  <Badge label={`#${row.rank_position}`} tone={isMe ? 'accent' : 'neutral'} small />
                </Pressable>
              );
            })}
          </View>
        )}

        {/* Friends flow */}
        <SectionTitle
          title="Friends"
          subtitle="Share your code or add someone by theirs."
        />
        <Card style={styles.card}>
          <Text style={styles.label}>Your friend code</Text>
          <View style={styles.codeRow}>
            <Text style={styles.codeText}>{friendCode ?? 'CALI-————'}</Text>
          </View>
          <Text style={styles.helpText}>
            Share this code so other athletes can send you a friend request.
          </Text>

          <Text style={[styles.label, { marginTop: spacing.sm }]}>Add a friend by code</Text>
          <View style={styles.inputRow}>
            <TextInput
              value={codeInput}
              onChangeText={setCodeInput}
              placeholder="CALI-7K3M"
              placeholderTextColor={colors.textFaint}
              autoCapitalize="characters"
              style={styles.input}
            />
            <PrimaryButton
              label="Add"
              onPress={() => void handleAddFriend()}
              disabled={codeInput.trim().length === 0}
            />
          </View>
          {codeMessage ? <Text style={styles.successText}>{codeMessage}</Text> : null}
          {codeError ? <Text style={styles.errorText}>{codeError}</Text> : null}

          {requests.length > 0 ? (
            <>
              <Text style={[styles.label, { marginTop: spacing.sm }]}>
                Pending requests
              </Text>
              {requests.map((request) => (
                <View key={request.id} style={styles.requestRow}>
                  <UserPlus size={15} color={colors.info} />
                  <Text style={styles.requestName} numberOfLines={1}>
                    {request.displayName ?? 'Athlete'}
                  </Text>
                  <Pressable
                    onPress={() => void handleRespond(request.id, true)}
                    style={[styles.requestButton, styles.acceptButton]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.acceptText}>Accept</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleRespond(request.id, false)}
                    style={styles.requestButton}
                    accessibilityRole="button"
                  >
                    <Text style={styles.declineText}>Decline</Text>
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}
        </Card>
      </ScrollView>

      {/* Public athlete card */}
      <Modal
        visible={selected !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.cardSheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Athlete card</Text>
              <Pressable onPress={() => setSelected(null)} hitSlop={12}>
                <X size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {selected ? <AthleteCard row={selected} /> : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

/**
 * A clean, read-only public profile card.
 *
 * Only public fields are shown: handle, country, F–S rank, XP level, streak
 * and the pinned showcase badges.
 */
function AthleteCard({ row }: { row: LeaderboardRow }) {
  const level = useMemo(() => levelFromXp(row.score), [row.score]);
  const rank = useMemo(() => xpLevelToUserRank(level.level), [level.level]);

  const badges = useMemo(
    () =>
      (row.showcased_badge_ids ?? [])
        .slice(0, 6)
        .map((badgeId) => getBadgeById(badgeId))
        .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge)),
    [row.showcased_badge_ids]
  );

  return (
    <View style={styles.athleteCard}>
      <View style={styles.athleteHeader}>
        <View style={styles.athleteAvatar}>
          <Trophy size={22} color={colors.accent} />
        </View>
        <View style={styles.athleteHeaderText}>
          <Text style={styles.athleteName}>{row.display_name}</Text>
          <Text style={styles.athleteCountry}>
            {row.country_code ? `Country: ${row.country_code}` : 'Country not set'}
          </Text>
        </View>
      </View>

      <View style={styles.athleteStats}>
        <View style={styles.athleteStat}>
          <Text style={[styles.athleteStatValue, { color: rank.color }]}>{rank.label}</Text>
          <Text style={styles.athleteStatLabel}>{rank.title}</Text>
        </View>
        <View style={styles.athleteStat}>
          <Text style={styles.athleteStatValue}>{level.level}</Text>
          <Text style={styles.athleteStatLabel}>XP level</Text>
        </View>
        <View style={styles.athleteStat}>
          <Text style={styles.athleteStatValue}>{row.score.toLocaleString()}</Text>
          <Text style={styles.athleteStatLabel}>Total XP</Text>
        </View>
        <View style={styles.athleteStat}>
          <Text style={styles.athleteStatValue}>#{row.rank_position}</Text>
          <Text style={styles.athleteStatLabel}>Rank</Text>
        </View>
      </View>

      <Text style={styles.showcaseLabel}>Showcase badges</Text>
      {badges.length === 0 ? (
        <Text style={styles.helpText}>This athlete has not pinned any badges yet.</Text>
      ) : (
        <View style={styles.badgeGrid}>
          {badges.map((badge) => (
            <View key={badge.badgeId} style={styles.badgeItem}>
              <ExerciseBadge badge={badge} size={68} />
              <Text numberOfLines={1} style={styles.badgeLabel}>
                {badge.exerciseName}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  headerText: { flex: 1 },
  eyebrow: { color: colors.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 2 },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  filterChipActive: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  filterText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.accent },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warnDim,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  noteText: { color: colors.textMuted, fontSize: 12, flex: 1, lineHeight: 17 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  rows: { gap: spacing.sm, marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  rowSelf: { borderColor: colors.accent },
  rankColumn: { width: 26, alignItems: 'center' },
  rankPosition: { color: colors.textMuted, fontSize: 15, fontWeight: '800' },
  rowInfo: { flex: 1 },
  rowName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  rowMeta: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  card: { gap: spacing.sm },
  label: { color: colors.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  codeRow: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  codeText: { color: colors.accent, fontSize: 20, fontWeight: '900', letterSpacing: 2 },
  helpText: { color: colors.textFaint, fontSize: 12, lineHeight: 17 },
  inputRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1,
  },
  successText: { color: colors.accent, fontSize: 12 },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 17 },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  requestName: { color: colors.text, fontSize: 13, flex: 1 },
  requestButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  acceptButton: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  acceptText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  declineText: { color: colors.textMuted, fontSize: 11, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  cardSheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  athleteCard: { gap: spacing.md },
  athleteHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  athleteAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accentDim,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  athleteHeaderText: { flex: 1 },
  athleteName: { color: colors.text, fontSize: 19, fontWeight: '800' },
  athleteCountry: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  athleteStats: { flexDirection: 'row', justifyContent: 'space-between' },
  athleteStat: { alignItems: 'center', flex: 1 },
  athleteStatValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  athleteStatLabel: { color: colors.textFaint, fontSize: 10, marginTop: 2 },
  showcaseLabel: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  badgeItem: { width: 76, alignItems: 'center', gap: 4 },
  badgeLabel: { color: colors.textMuted, fontSize: 10, textAlign: 'center' },
});
