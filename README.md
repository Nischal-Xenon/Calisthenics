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
  (tabs)/               Today, Tracks, Profile
  auth.tsx              sign-in / sign-up / offline preview
  onboarding.tsx        four-step wizard
  exercise/[id].tsx     logging, completion sheet, badge unlock
src/
  data/                 bundled exercise dataset + typed accessors
  lib/                  progress/DAG engine, supabase client, sync, hashing, badges
  state/AppState.tsx    app state, persistence, background sync
  components/           shared UI, exercise mannequin, collectible badge
supabase/schema.sql     tables, RLS policies, triggers
```

## Safety notes

- Under-18 athletes only ever see `age_safe_under_18` exercises, with 1–3 sets and 6–15 reps.
- Straight-arm tendon-intensive and inverted progressions are never skipped.
- A PAR-Q+ red flag blocks advanced and inverted work until medical clearance.
