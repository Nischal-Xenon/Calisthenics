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
- **Searchable locale pickers** — the onboarding wizard picks the country and the timezone from searchable modal sheets (flag + full name + ISO code, IANA zone + live UTC offset) instead of free-text fields. "Use Device Timezone" reads `Intl.DateTimeFormat().resolvedOptions().timeZone` (no GPS), and "Use Approximate Location for Country" asks for explicit consent before a single coarse `expo-location` fix that is reverse-geocoded to an ISO country code — the coordinates are never stored.
- **Server-side exercise catalog** — `public.exercises` in Supabase is the source of truth for the catalog. The app syncs it in the background and keeps a local fallback so it stays usable offline.
- **Online-gated progression** — today's assigned workout runs 100% offline from the assigned cache, while "Move to Next Level", "Try Next Level" and "Change Aim" fetch the newly assigned node from the server. When the server cannot be reached nothing is unlocked: the athlete sees "Connect to the internet to load your next level." with a Retry button.
- **Sign-out that always works** — signing out attempts `supabase.auth.signOut()` in a try/catch, ignores offline/unconfigured errors, clears and persists the local-preview flag, clears the active session, resets auth state immediately and routes to `/auth`. In Local Preview the profile button reads "Exit Local Preview / Sign Out".
- **Unclipped session header** — the guided player keeps its top controls and the phase bar in a fixed, non-scrolling block with its own bottom padding and a hairline border; the scrolling content below starts at `paddingTop: 16` and exercise headings wrap to two lines.
- **Room-readable timer** — the session countdown is a 88px tabular-numeral readout wrapped in an SVG progress ring: cyan for rest, green for holds, violet for the cool-down, and amber for the final five seconds. The −15s / +15s / Skip controls sit comfortably spaced beneath it.
- **Readable 2D mannequin** — the figure is ~25% larger with rounded capsule limbs, distinct near/far-side shading and a visible floor line. Squat-style movements pin the ankle so the feet stay flat while the hips hinge backwards and the knees travel forwards; assisted squats put a box behind the hips, wall work puts the wall on the facing edge, and hangs anchor the bar overhead at hand-grip height.
- **Swipeable bottom tabs** — on native, the four tabs (Today ↔ Tracks ↔ Leaderboard ↔ Profile) swipe left/right through a bottom-positioned pager whose active pill tracks the gesture. Web keeps the non-swipeable bottom bar because `react-native-pager-view` is native-only. The library stays a hidden read-only route reached from Profile.
- **Keep-awake + countdown cues** — the Guided Session Player holds the screen awake and, on the final 3‑2‑1 and completion of every hold, rest and cool-down, fires a haptic pulse plus a soft chime where available. A header toggle persists the Sound / Haptic preference in AsyncStorage.
- **History & personal records** — Profile shows lifetime workouts, sets, reps and hold time plus a link to a full History screen with per-exercise PRs (best reps / hold, F → S rank, mastery status) and a recent-sessions feed. All of it is read from local progress and works offline.
- **Offline training reminders** — a Profile toggle and time stepper schedule purely local weekly notifications on the athlete's training days (no server, no push tokens), with permission denial handled gracefully and clean cancel/reschedule on every change.
- **Installable Android APK** — `eas.json` ships a `preview` profile that builds a directly installable `.apk` and a `production` profile that builds an `.aab`.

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

## Build an Android APK (EAS)

The `preview` profile in `eas.json` emits a directly installable `.apk` (the `production` profile emits an `.aab` for the Play Store). Install the CLI once, then build:

```bash
bun add -g eas-cli
eas login
eas build --platform android --profile preview
```

Before the first build, add **`EXPO_PUBLIC_SUPABASE_URL`** and **`EXPO_PUBLIC_SUPABASE_ANON_KEY`** to the project's Expo/EAS **Environment Variables** (Project → Environment Variables), not just to a local `.env`. Never add a `service_role` key there.

## Database

Apply `supabase/schema.sql` in the Supabase SQL editor. It creates:

- `profiles` — biometrics, goals, onboarding state, showcase badges.
- `user_exercise_progress` — per-exercise targets, bests and mastery.
- `user_badges` — unlocked collectibles, unique on `(user_id, badge_id)`.
- `xp_events` — idempotent XP ledger, unique on `(user_id, event_id)` so retries never double-count.

Plus triggers that create a profile row for every new auth user and keep `updated_at` fresh.

### v5 migration — the exercise catalog

Apply `supabase/migrations_v5_exercises.sql` after the base schema. It creates:

- `public.exercises` — one row per exercise, mirroring the app's `Exercise` shape (`movement_pattern`, `level`, `difficulty_tier`, `base_xp`, muscle/equipment/prerequisite/joint-friendly arrays, mastery criteria, form guide, common mistakes and the animation keyframes).
- Row-level security is **enabled**, and the only policy is `exercises_select_authenticated` — `SELECT` for authenticated users. There are deliberately **no** INSERT, UPDATE or DELETE policies, so the catalog can only be written from the SQL editor or a trusted backend.
- Indexes on `movement_pattern`, `level` and a GIN index on `prerequisite_ids` (used by the "next level" lookup), plus an `updated_at` trigger.

Seed it with `supabase/seed_exercises.sql` — a single upsert of all 22 exercises with `on conflict (exercise_id) do update`, so it is safe to re-run after changing the dataset. Regenerate the seed from the bundled JSON with:

```bash
bun run scripts/generate_exercise_seed.ts
```

### v4 migration

Apply `supabase/migrations_v4_leaderboards.sql` after the base schema. It is additive and adds:

- `profiles.friend_code` (unique), `profiles.calibrated_step_length_cm`, `profiles.xp_achieved_at`.
- `friendships` — requester/addressee/status (`pending`, `accepted`, `declined`), readable by participants only.
- `daily_step_logs` — one row per `(user_id, log_date)`, owner-only access.
- `get_leaderboard(scope, window, country_code, user_id, limit)` — `SECURITY DEFINER` RPC returning only `user_id`, `display_name`, `country_code`, `score`, `achieved_at`, `showcased_badge_ids`, `rank_position`, ranked by `score DESC, achieved_at ASC, user_id ASC`.
- `get_public_athlete(user_id)` — the public athlete card fields only.

Neither RPC ever returns email, age, height, weight, sex, PAR-Q+ answers or `under18_mode`.

### Reset the database

If a partial or modified apply left the schema in an inconsistent state, rebuild from scratch instead of re-running the migrations over it:

- `supabase/reset.sql` — **destructive**: drops the app's tables, functions, enum types and the `auth.users` signup trigger. It never deletes `auth.users`, so accounts survive, but all profiles, progress, XP, badges, friendships, steps and the catalog are erased.
- `supabase/reset_and_apply_all.sql` — a generated one-paste file that runs `reset.sql → schema.sql → v4 → v5 → seed_exercises.sql` in order. Paste the whole file into the SQL Editor and run once.

After a rebuild, `select count(*) from public.exercises;` should return **22**.

### Permissions

The optional country-by-location helper needs location permission. `expo-location` is registered as a config plugin in `app.json` with `locationWhenInUsePermission` (iOS) and coarse location permissions (Android). It is only ever used after an explicit in-app consent prompt; denial or unavailability falls back to the manual searchable country picker.

Step tracking needs motion/activity-recognition permission. `expo-sensors` is registered as a config plugin in `app.json` with `NSMotionUsageDescription` (iOS) and `ACTIVITY_RECOGNITION` / `BODY_SENSORS` (Android). On web, simulators or after a denial, the app falls back to an unavailable provider that explains why no steps are counted.

## Offline-first sync

Writes land in AsyncStorage immediately and are synced to Supabase in the background (debounced). The app is fully usable with no network.

### The exercise store

`src/data/exerciseStore.ts` is the single entry point to the catalog. It keeps three tiers:

1. `server` — the catalog fetched from `public.exercises` (the source of truth).
2. `cache` — the last snapshot written to AsyncStorage under `calisthenics.exerciseCatalog.v1`.
3. `local` — the small bundled starter subset (`src/data/starterCatalog.ts`, 9 root exercises), used in Local Preview and before the first successful sync.

The full 22-exercise reference catalog is **not** bundled into the client. It lives at `supabase/data/exercises.seed.json` and is only used to generate the SQL seed, so the app binary never ships the whole dataset.

On top of that an **assigned-only cache** is written under `calisthenics.assignedExercises.v1`. It holds exactly what the athlete needs today: the mandatory warm-up block, the active main DAG frontier and their `joint_friendly_alt_ids`. Today's session therefore runs completely offline from that cache.

Unlocking the *next* level is deliberately different. `loadNextLevel(exerciseId)` queries the server for the node that lists the current exercise as a prerequisite. If the request fails, the call returns `status: 'offline'` with the message *"Connect to the internet to load your next level."* and **nothing is unlocked**: the current exercise and all logged progress stay untouched and the UI shows a Retry button. The next level is never faked from the local catalog.

This gate applies whenever Supabase is configured. In **Local Preview** (no Supabase credentials at all) there is no server to reach, so the bundled catalog stays authoritative for the preview flow and the Today tab shows a small "Offline Preview" badge instead.

`src/data/exercises.ts` keeps the deprecated `getExerciseById` / `ALL_EXERCISES` helpers working by delegating to the store's active catalog, so the DAG and session logic was not rewritten.

## Startup resilience

Startup is local-first so the app never sits on the splash screen waiting on the network.

- **Two-phase hydration** — `src/state/AppState.tsx` reads the local profile, progress, preview flag and active session from AsyncStorage and hydrates the exercise cache *before* touching Supabase. `hydrated` is set in a `finally` block, so a failing local read can never strand the app.
- **Background auth resolution** — `supabase.auth.getSession()`, the remote profile fetch and the catalog refresh run afterwards and are best-effort. A **10 s hydration watchdog** (`HYDRATION_DEADLINE_MS`) flips `authMode` from `loading` to `signed-out` if the session cannot be resolved in time, so the route gate always opens.
- **Time-boxed network calls** — `src/lib/timeout.ts` exposes `withTimeout(promise, ms, fallback)` plus `DEFAULT_NETWORK_TIMEOUT_MS = 8000`. The exercise store applies it to the catalog refresh, the assigned-exercise fetch, the next-level lookup, the server probe and the access check. A timeout is treated as a failure, not as success: `probeServer()` reports `false`, and next-level requests reach the offline notice.
- **Fail-safe catalog** — if the cache cannot be parsed, the store falls back to the bundled starter catalog marked `source: 'local'` and `hydrated: true`, so the DAG always has a usable graph.
- **Cycle guard** — `getWarmupFor()` tracks visited exercise ids before recursing into prerequisites, so a malformed server catalog cannot cause infinite recursion.
- **Route gate** — `app/_layout.tsx` mounts an error boundary around the whole tree and never redirects while `authMode === 'loading'`; `app/index.tsx` shows a loading state instead of bouncing to onboarding or the tabs.
- **Metro scoping** — `metro.config.js` excludes `.ideavo/`, `scripts/out/` and `supabase/` from the bundler watcher so the ~6,000 non-app files in those directories are not crawled during a build.

## Scripts

```bash
bun run typecheck   # tsc --noEmit
bun run dev         # start the dev server on port 4000
bun run build:web   # static web export
bun run smoke:hydration  # timeout/fallback smoke test
bun run smoke:assignment # DAG / frontier / warm-up smoke test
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
  data/                 starter subset + typed accessors
                         + cooldown.ts (typed cool-down routine constant)
                         + countries.ts / timezones.ts (locale picker data)
                         + exerciseTypes.ts (pure types) + exerciseStore.ts (hybrid catalog)
                         + starterCatalog.ts (bundled 9-exercise fallback)
                         + exerciseStore.types.ts (assigned-cache types)
  lib/                  progress/DAG engine, supabase client, sync, hashing, badges,
                         steps engine, leaderboard/friends, session.ts (plan + state)
  state/AppState.tsx    app state, persistence, background sync
  components/           shared UI, exercise mannequin, collectible badge,
                         stride calibration sheet, phase progress bar, session timers,
                         SearchablePicker.tsx (searchable modal picker)
supabase/schema.sql     base tables, RLS policies, triggers
supabase/migrations_v4_leaderboards.sql   friends, step logs, leaderboard RPCs
supabase/migrations_v5_exercises.sql      server-side exercise catalog (read-only RLS)
supabase/seed_exercises.sql              upsert seed for all 22 exercises
supabase/data/exercises.seed.json        full reference catalog (never imported by the client)
scripts/generate_exercise_seed.ts        regenerates the seed from exercises.seed.json
scripts/generate_starter_subset.ts      regenerates the bundled starter subset
scripts/render-poses.ts                 renders every exercise pose to scripts/out/*.svg
```

`bun run scripts/render-poses.ts` writes one SVG pose sheet per exercise into
`scripts/out/` (git-ignored). The sheets are the fastest way to check the
mannequin geometry — the assisted squat, split squat, wall push-up, incline
push-up, wall slide, incline row, dead hang, scapular pull and tibialis raise
all carry props that are placed against the figure.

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
