/**
 * Unified F → S ranking.
 *
 * This module is the single source of truth for every rank shown in the app:
 * both per-exercise ranks (derived from `exercise.level`) and the overall
 * player rank (derived from the athlete's XP level).
 *
 * Nothing here touches the network — ranks are pure functions of a level
 * number, so they are deterministic and offline-capable.
 */

export interface RankInfo {
  /** The stamped label, e.g. `F`, `F+`, `E+`, `S★`. */
  label: string;
  /** The main letter of the rank family, e.g. `F`, `E`, `S`. */
  letter: string;
  /** Exact hex colour for this rank. */
  color: string;
  /** Human title for the rank, e.g. `Beginner`, `Grandmaster`. */
  title: string;
}

/**
 * Exercise level → rank.
 *
 * Levels outside 1–16 clamp to the nearest defined rank.
 */
const EXERCISE_RANKS: Record<number, RankInfo> = {
  1: { label: 'F', letter: 'F', color: '#94A3B8', title: 'Beginner' },
  2: { label: 'F+', letter: 'F', color: '#94A3B8', title: 'Foundation' },
  3: { label: 'E', letter: 'E', color: '#22C55E', title: 'Novice' },
  4: { label: 'E+', letter: 'E', color: '#22C55E', title: 'Developing' },
  5: { label: 'D', letter: 'D', color: '#06B6D4', title: 'Intermediate' },
  6: { label: 'D+', letter: 'D', color: '#06B6D4', title: 'Proficient' },
  7: { label: 'C', letter: 'C', color: '#3B82F6', title: 'Competent' },
  8: { label: 'C+', letter: 'C', color: '#3B82F6', title: 'Strong' },
  9: { label: 'B', letter: 'B', color: '#8B5CF6', title: 'Advanced' },
  10: { label: 'B+', letter: 'B', color: '#8B5CF6', title: 'High Advanced' },
  11: { label: 'A', letter: 'A', color: '#F59E0B', title: 'Expert' },
  12: { label: 'A+', letter: 'A', color: '#F59E0B', title: 'Elite' },
  13: { label: 'S-', letter: 'S', color: '#F43F5E', title: 'Master' },
  14: { label: 'S', letter: 'S', color: '#F43F5E', title: 'Grandmaster' },
  15: { label: 'S+', letter: 'S', color: '#F43F5E', title: 'World Class' },
  16: { label: 'S★', letter: 'S', color: '#F43F5E', title: 'Peak' },
};

/** Rank used when a level falls outside the table. */
const FALLBACK_RANK: RankInfo = EXERCISE_RANKS[1];

/** Maps an exercise level onto its F → S rank. */
export function levelToRank(level: number): RankInfo {
  const clamped = Math.max(1, Math.min(16, Math.round(level)));
  return EXERCISE_RANKS[clamped] ?? FALLBACK_RANK;
}

/**
 * Overall player rank bands, driven by the athlete's XP level.
 */
const USER_RANK_BANDS: { min: number; rank: RankInfo }[] = [
  { min: 1, rank: { label: 'F', letter: 'F', color: '#94A3B8', title: 'Rookie' } },
  { min: 5, rank: { label: 'E', letter: 'E', color: '#22C55E', title: 'Novice' } },
  { min: 10, rank: { label: 'D', letter: 'D', color: '#06B6D4', title: 'Intermediate' } },
  { min: 16, rank: { label: 'C', letter: 'C', color: '#3B82F6', title: 'Competent' } },
  { min: 23, rank: { label: 'B', letter: 'B', color: '#8B5CF6', title: 'Advanced' } },
  { min: 31, rank: { label: 'A', letter: 'A', color: '#F59E0B', title: 'Expert' } },
  { min: 41, rank: { label: 'S', letter: 'S', color: '#F43F5E', title: 'Grandmaster' } },
];

/**
 * Maps an overall XP level onto the player F → S rank.
 *
 * L1–4 → F, L5–9 → E, L10–15 → D, L16–22 → C, L23–30 → B, L31–40 → A, L41+ → S.
 */
export function xpLevelToUserRank(userLevel: number): RankInfo {
  const level = Math.max(1, Math.floor(userLevel));
  let rank = USER_RANK_BANDS[0].rank;
  for (const band of USER_RANK_BANDS) {
    if (level >= band.min) rank = band.rank;
  }
  return rank;
}

/**
 * The canonical colour for a rank family letter (F, E, D, C, B, A, S).
 * Returns `null` for unknown letters.
 */
export function rankColorForLetter(letter: string): string | null {
  const match = Object.values(EXERCISE_RANKS).find((rank) => rank.letter === letter);
  return match ? match.color : null;
}

/** The rank families used by the badge filter, in ascending order. */
export const RANK_FILTERS = ['All', 'F', 'E', 'D', 'C', 'B', 'A', 'S'] as const;

export type RankFilter = (typeof RANK_FILTERS)[number];
