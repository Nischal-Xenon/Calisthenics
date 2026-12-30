# Calisthenics Path

A deterministic, offline-first calisthenics coach built with Expo SDK 54, React Native 0.81.4 and expo-router.

Everything the app decides — workout assignment, prerequisite pathing, XP, levels, ranks, streaks, quests and badges — is computed on-device from the bundled exercise dataset. There are no runtime AI or LLM calls, and no network dependency for core training logic.

## Features

- **Authentication** — Supabase email/password sign-in and sign-up, plus a local offline preview mode when Supabase is not configured. Sessions are persisted with `expo-secure-store` on native and AsyncStorage on web.
- **Onboarding** — a four-step wizard: biometrics, the official seven-question PAR-Q+, equipment/limitations/schedule, then primary and secondary aims.
- **Aim-first assignment** — today's session is derived from the athlete's active aim, equipment, pain tags, PAR-Q+ status and under-18 mode, and always includes the mandatory wrist-prep warm-up.
- **Prerequisite DAG** — real `prerequisite_ids` are topologically sorted with Kahn's algorithm; there is no hardcoded wrist bypass.
- **True mastery** — an exercise is mastered only when logged sets, reps or hold seconds meet its `mastery_criteria`.
- **Canonical progression** — XP-to-next-level follows `round((100 * L^1.5) / 10) * 10` and levels map to the F → S rank scale (`F`, `F+`, `E` … `S★`).
- **Completion choices** — after logging a set you can increase reps/hold (capped at 25 reps / 90 s) or move to the next level.
- **Collectible badges** — every exercise has a deterministic SVG medal stamped with its F → S rank; mastering it unlocks the badge, and up to six can be pinned to the profile showcase.
- **Profile & trophy case** — level, overall F → S player rank, showcase shelf, earned and locked medals, aim, equipment, limitations, PAR-Q+ status.
- **Read-only roadmap** — the Tracks tab shows the skill DAG with mastered, active and locked nodes.
- **Step tracking** — the daily step quest reads the phone's hardware pedometer via `expo-sensors`, converting steps into distance with a height/sex-derived step length that the athlete can calibrate by stride.
- **Anti-cheat guardrails** — step readings are rejected when they imply an impossible velocity (> 250 steps/min), the same day is never credited twice, and only the first 15,000 steps of the day earn XP.
- **Leaderboards** — Global, National and Friends scopes over Weekly and All-Time windows, resolved server-side by a privacy-safe SQL function, with a public athlete card showing only handle, country, rank and pinned badges.
- **Friends** — every athlete gets a shareable `CALI-XXXX` code; requests can be sent, accepted or declined, and accepted friends are the "Friends" leaderboard scope.
- **Streak freezes** — one missed day can be absorbed with a freeze token; tokens are earned every 7 active days and capped at 2.
- **Guided Session Player** — a full-screen, dark, distraction-free workout player with a `WARM-UP → MAIN SETS → COOL-DOWN → SUMMARY` phase bar. Warm-up auto-loads today's wrist-prep nodes; main sets run set-by-set with a looping mannequin, the F → S rank badge, a "Form & Mistakes" sheet, rep steppers and high-contrast hold countdowns; rest is automatic from each exercise's `rest_seconds` with ±15 s and skip; the cool-down is a typed four-item release routine; the summary reports time, sets, reps, hold seconds, XP, unlocked badges (with "Pin to Profile") and the per-exercise progression choice.
- **No one-tap shortcuts** — the Today tab and the exercise reference screen offer no "Complete" button. XP and mastery can only be earned by performing the real sets inside the player.
- **Crash-safe sessions** — the in-progress session (`currentPhase`, `exerciseIndex`, `setIndex`, `loggedSets`, `startedAt`) is written to AsyncStorage after every logged set, so closing the app mid-workout brings back a **Resume Session** button.
- **Four tabs** — Today, Tracks, Leaderboard and Profile. The exercise library is retained as a read-only form reference but is no longer a visible tab.

## Getting started

```bash
bun install
cp .env.example .env
bun run dev
```

`bunx` is not available in this environment; use `bun x expo …` for Expo CLI commands.

### Environment variables

Only two public variables are used, and both are read from the client:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | The public anon key |

Never place a `service_role` key in the app or in `.env`. All row access is restricted with row-level security to `auth.uid()`.

If Supabase is not configured, the auth screen offers a **Continue offline** path that runs the full app against local storage.

## Database

Apply `supabase/schema.sql` in the Supabase SQL editor. It creates:

- `profiles` — biometrics, goals, onboarding state, showcase badges.
- `user_exercise_progress` — per-exercise targets, bests and mastery.
- `user_badges` — unlocked collectibles, unique on `(user_id, badge_id)`.
- `xp_events` — idempotent XP ledger, unique on `(user_id, event_id)` so retries never double-count.

Plus triggers that create a profile row for every new auth user and keep `updated_at` fresh.

### v4 migration

Apply `supabase/migrations_v4_leaderboards.sql` after the base schema. It is additive and adds:

- `profiles.friend_code` (unique), `profiles.calibrated_step_length_cm`, `profiles.xp_achieved_at`.
- `friendships` — requester/addressee/status (`pending`, `accepted`, `declined`), readable by participants only.
- `daily_step_logs` — one row per `(user_id, log_date)`, owner-only access.
- `get_leaderboard(scope, window, country_code, user_id, limit)` — `SECURITY DEFINER` RPC returning only `user_id`, `display_name`, `country_code`, `score`, `achieved_at`, `showcased_badge_ids`, `rank_position`, ranked by `score DESC, achieved_at ASC, user_id ASC`.
- `get_public_athlete(user_id)` — the public athlete card fields only.

Neither RPC ever returns email, age, height, weight, sex, PAR-Q+ answers or `under18_mode`.

### Permissions

Step tracking needs motion/activity-recognition permission. `expo-sensors` is registered as a config plugin in `app.json` with `NSMotionUsageDescription` (iOS) and `ACTIVITY_RECOGNITION` / `BODY_SENSORS` (Android). On web, simulators or after a denial, the app falls back to an unavailable provider that explains why no steps are counted.

## Offline-first sync

Writes land in AsyncStorage immediately and are synced to Supabase in the background (debounced). The app is fully usable with no network.

## Scripts

```bash
bun run typecheck   # tsc --noEmit
bun run dev         # start the dev server on port 4000
bun run build:web   # static web export
```

## Project layout

```
app/                    expo-router screens
  (tabs)/               Today, Tracks, Leaderboard, Profile (+ hidden library reference)
  auth.tsx              sign-in / sign-up / offline preview
  onboarding.tsx        four-step wizard
  session.tsx           Guided Session Player (warm-up → main → cool-down → summary)
  exercise/[id].tsx     read-only form reference (no XP-granting actions)
src/
  data/                 bundled exercise dataset + typed accessors
                         + cooldown.ts (typed cool-down routine constant)
  lib/                  progress/DAG engine, supabase client, sync, hashing, badges,
                         steps engine, leaderboard/friends, session.ts (plan + state)
  state/AppState.tsx    app state, persistence, background sync
  components/           shared UI, exercise mannequin, collectible badge,
                         stride calibration sheet, phase progress bar, session timers
supabase/schema.sql     base tables, RLS policies, triggers
supabase/migrations_v4_leaderboards.sql   friends, step logs, leaderboard RPCs
```

## Guided session

The player lives in `app/session.tsx` and is driven by a deterministic plan
(`src/lib/session.ts`):

- `buildSessionPlan(profile, progress, todayKey)` produces the warm-up block
  (today's wrist-prep ancestors), the main block (the DAG frontier, respecting
  aim, equipment, pain tags, PAR-Q+ and under-18 mode) and an estimated
  duration.
- `createActiveSession` / `readActiveSession` / `writeActiveSession` own the
  persisted session. Every logged set advances the indices and rewrites the
  session, so the stored state always points at the *next* set to perform.
- `splitCommitEntries` separates the logged work into a **completed** bucket
  (worth XP) and a **partial** bucket (saved locally, worth nothing). It grades
  against the targets that were actually assigned, so an under-18 profile with
  gentler targets is not penalised, and ending a session early can never award
  the XP of a session that was never finished.
- XP is committed once, when the summary is reached, through
  `commitSessionSplit` → `recordSessionSplit`. The XP event ids are
  deterministic (`session:<date>:<exerciseId>`, `mastery:<exerciseId>`), so a
  retry can never double-count.

## Safety notes

- Under-18 athletes only ever see `age_safe_under_18` exercises, with 1–3 sets and 6–15 reps.
- Straight-arm tendon-intensive and inverted progressions are never skipped.
- A PAR-Q+ red flag blocks advanced and inverted work until medical clearance.
