import { getSupabase } from './supabase';
import { localStore, readJson, writeJson } from './storage';

/**
 * Leaderboard data access.
 *
 * All reads go through the `get_leaderboard` RPC, which only ever exposes
 * public columns. No private profile, health or PAR-Q+ field is selected
 * here — the privacy rule is enforced in SQL first, and mirrored here so the
 * client can never request them by accident.
 */

export type LeaderboardScope = 'global' | 'national' | 'friends';
export type LeaderboardWindow = 'weekly' | 'all_time';

export interface LeaderboardRow {
  user_id: string;
  display_name: string;
  country_code: string | null;
  score: number;
  achieved_at: string;
  showcased_badge_ids: string[] | null;
  rank_position: number;
}

export interface LeaderboardResponse {
  rows: LeaderboardRow[];
  error?: string;
  /** True when the rows came from the offline cache rather than the network. */
  cached?: boolean;
}

/** Cache key for the last leaderboard snapshot. */
const LEADERBOARD_CACHE_KEY = 'calisthenics.leaderboard.v1';

/** The only columns a leaderboard query is ever allowed to read. */
export const PUBLIC_LEADERBOARD_COLUMNS =
  'user_id,display_name,country_code,score,achieved_at,showcased_badge_ids,rank_position' as const;

/**
 * Fetches a leaderboard page.
 *
 * The RPC computes the ranking server-side with the deterministic 3-step
 * tie-breaker: score DESC, achieved_at ASC, user_id ASC.
 */
export async function fetchLeaderboard(options: {
  scope: LeaderboardScope;
  window: LeaderboardWindow;
  countryCode: string | null;
  userId: string | null;
  limit?: number;
}): Promise<LeaderboardResponse> {
  const supabase = getSupabase();
  if (!supabase) return { rows: [], error: 'supabase-not-configured' };

  const { data, error } = await supabase.rpc('get_leaderboard', {
    p_scope: options.scope,
    p_window: options.window,
    p_country_code: options.countryCode,
    p_user_id: options.userId,
    p_limit: options.limit ?? 50,
  });

  if (error) {
    // Fall back to the last cached snapshot rather than showing nothing.
    const cached = await readLeaderboardCache();
    if (cached.length > 0) return { rows: cached, cached: true };
    return { rows: [], error: error.message };
  }

  const rows = (Array.isArray(data) ? data : []) as LeaderboardRow[];
  await writeLeaderboardCache(rows);
  return { rows };
}

/** Reads the last successful leaderboard snapshot from local storage. */
export async function readLeaderboardCache(): Promise<LeaderboardRow[]> {
  return readJson<LeaderboardRow[]>(localStore, LEADERBOARD_CACHE_KEY, []);
}

/** Stores a leaderboard snapshot for offline viewing. */
export async function writeLeaderboardCache(rows: LeaderboardRow[]): Promise<void> {
  await writeJson(localStore, LEADERBOARD_CACHE_KEY, rows.slice(0, 50));
}

/* ------------------------------------------------------------------ */
/* Friends                                                            */
/* ------------------------------------------------------------------ */

export type FriendshipStatus = 'pending' | 'accepted';

export interface FriendRequest {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  createdAt: string;
  /** Display handle of the other athlete, when it could be resolved. */
  displayName: string | null;
}

export interface FriendCodeResult {
  ok: boolean;
  error?: string;
  code?: string;
}

const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a short, readable friend code such as `CALI-7K3M`.
 *
 * The random part comes from `Math.random`; this is a share handle, not a
 * secret, and the server enforces uniqueness.
 */
export function generateFriendCode(): string {
  let body = '';
  for (let i = 0; i < 4; i += 1) {
    body += FRIEND_CODE_ALPHABET[Math.floor(Math.random() * FRIEND_CODE_ALPHABET.length)];
  }
  return `CALI-${body}`;
}

/** Normalises a user-typed friend code. */
export function normaliseFriendCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.startsWith('CALI')) {
    const body = cleaned.slice(4);
    return body.length > 0 ? `CALI-${body}` : '';
  }
  return `CALI-${cleaned}`;
}

/**
 * Fetches the athlete's own friend code.
 *
 * The server value always wins. When the server has none yet, the locally
 * generated code is offered first, and only a fresh code is minted if the
 * preferred one is already taken.
 */
export async function ensureFriendCode(
  userId: string,
  preferredCode?: string | null
): Promise<FriendCodeResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const { data: existing, error: readError } = await supabase
    .from('profiles')
    .select('friend_code')
    .eq('id', userId)
    .maybeSingle();

  if (readError) return { ok: false, error: readError.message };
  if (existing?.friend_code) return { ok: true, code: existing.friend_code as string };

  const candidates = preferredCode ? [preferredCode, generateFriendCode()] : [generateFriendCode()];

  for (const code of candidates) {
    const { error } = await supabase
      .from('profiles')
      .update({ friend_code: code })
      .eq('id', userId);

    if (!error) return { ok: true, code };
    // A unique violation means the code is taken — try the next candidate.
    if (error.code !== '23505') return { ok: false, error: error.message };
  }

  return { ok: false, error: 'Could not allocate a friend code.' };
}

/** Sends a friend request using a shareable code. */
export async function sendFriendRequest(
  userId: string,
  rawCode: string
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const code = normaliseFriendCode(rawCode);
  if (!code) return { ok: false, error: 'Enter a friend code.' };

  const { data: target, error: targetError } = await supabase
    .from('profiles')
    .select('id')
    .eq('friend_code', code)
    .maybeSingle();

  if (targetError) return { ok: false, error: targetError.message };
  if (!target) return { ok: false, error: 'No athlete uses that code.' };
  if (target.id === userId) return { ok: false, error: 'That is your own code.' };

  const { error } = await supabase.from('friendships').insert({
    requester_id: userId,
    addressee_id: target.id,
    status: 'pending',
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'A request already exists for that athlete.' };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

/** Lists pending requests addressed to the athlete. */
export async function fetchPendingRequests(
  userId: string
): Promise<{ requests: FriendRequest[]; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { requests: [] };

  const { data, error } = await supabase
    .from('friendships')
    .select('id,requester_id,addressee_id,status,created_at')
    .eq('addressee_id', userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  if (error) return { requests: [], error: error.message };

  const rows = (data ?? []) as {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: FriendshipStatus;
    created_at: string;
  }[];

  const requests: FriendRequest[] = rows.map((row) => ({
    id: row.id,
    requesterId: row.requester_id,
    addresseeId: row.addressee_id,
    status: row.status,
    createdAt: row.created_at,
    displayName: null,
  }));

  // Best-effort display handles.
  const handles = await fetchDisplayNames(rows.map((row) => row.requester_id));
  for (const request of requests) {
    request.displayName = handles[request.requesterId] ?? null;
  }

  return { requests };
}

/** Accepts or declines a pending request. */
export async function respondToFriendRequest(
  requestId: string,
  accept: boolean
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, error: 'supabase-not-configured' };

  const { error } = await supabase
    .from('friendships')
    .update({ status: accept ? 'accepted' : 'declined' })
    .eq('id', requestId);

  return error ? { ok: false, error: error.message } : { ok: true };
}

/**
 * Resolves display handles for a set of user ids.
 *
 * Only `id` and `display_name` are read — never any private field.
 */
export async function fetchDisplayNames(
  userIds: string[]
): Promise<Record<string, string>> {
  const supabase = getSupabase();
  if (!supabase || userIds.length === 0) return {};

  const unique = Array.from(new Set(userIds));
  const { data, error } = await supabase
    .from('profiles')
    .select('id,display_name')
    .in('id', unique);

  if (error) return {};

  const handles: Record<string, string> = {};
  for (const row of (data ?? []) as { id: string; display_name: string | null }[]) {
    handles[row.id] = row.display_name ?? 'Athlete';
  }
  return handles;
}
