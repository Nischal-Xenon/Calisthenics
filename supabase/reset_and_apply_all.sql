-- =====================================================================
-- Calisthenics Coach — ONE-PASTE reset + rebuild
-- ---------------------------------------------------------------------
-- GENERATED FILE. Do not edit by hand; regenerate from reset.sql,
-- schema.sql, migrations_v4_leaderboards.sql, migrations_v5_exercises.sql
-- and seed_exercises.sql.
--
-- DESTRUCTIVE: drops all app tables/functions/enums (auth.users accounts
-- are preserved) and then rebuilds the full schema + catalog in order.
--
-- Paste the whole file into the Supabase SQL Editor and run it once.
-- Expected result at the end: public.exercises has 22 rows.
-- =====================================================================


-- >>>>>>>>>>>>>>>>>> BEGIN supabase/reset.sql >>>>>>>>>>>>>>>>>>
-- =====================================================================
-- Calisthenics Coach — full reset of the APPLICATION schema
-- ---------------------------------------------------------------------
-- DESTRUCTIVE. Removes every table, function, trigger and enum this
-- project creates inside `public`, plus the signup trigger on
-- `auth.users`.
--
-- It does NOT delete the auth schema itself: existing user accounts in
-- auth.users are preserved. But all app data is erased — profiles,
-- progress, XP ledger, earned badges, friendships, step logs and the
-- exercise catalog.
--
-- Use this only when you want a guaranteed clean slate, then apply in
-- this order:
--   1) schema.sql
--   2) migrations_v4_leaderboards.sql
--   3) migrations_v5_exercises.sql
--   4) seed_exercises.sql
-- Or run reset_and_apply_all.sql, which executes all five in order.
-- =====================================================================

-- Trigger on auth.users (created by schema.sql)
drop trigger if exists on_auth_user_created on auth.users;

-- Functions (dropped before the tables/types they may reference)
drop function if exists public.get_leaderboard(text, text, text, uuid, integer) cascade;
drop function if exists public.get_public_athlete(uuid) cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.touch_updated_at() cascade;
drop function if exists public.touch_exercises_updated_at() cascade;

-- Tables (CASCADE removes dependent FKs, indexes, policies and triggers)
drop table if exists public.friendships cascade;
drop table if exists public.daily_step_logs cascade;
drop table if exists public.user_badges cascade;
drop table if exists public.user_exercise_progress cascade;
drop table if exists public.xp_events cascade;
drop table if exists public.exercises cascade;
drop table if exists public.profiles cascade;

-- Enums
drop type if exists public.exercise_status cascade;
drop type if exists public.difficulty_tier cascade;

-- >>>>>>>>>>>>>>>>>> BEGIN supabase/schema.sql >>>>>>>>>>>>>>>>>>
-- =====================================================================
-- Calisthenics Coach — Supabase schema
-- =====================================================================
-- Apply with the Supabase CLI (`supabase db push`) or by pasting this file
-- into the SQL editor of a fresh project.
--
-- Every table is locked down with Row Level Security: an athlete can only
-- ever read or write their own rows. Badge definitions are public reference
-- data, while earned badges stay private to their owner.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------

do $$ begin
  create type public.exercise_status as enum ('locked', 'active', 'mastered');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.difficulty_tier as enum ('easy', 'medium', 'hard', 'elite');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- profiles — one row per athlete, keyed by the auth.users id
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  age integer,
  height_cm numeric(5, 2),
  weight_kg numeric(5, 2),
  sex text,
  country_code text,
  timezone text,
  locked_timezone boolean not null default false,
  unit_preference text not null default 'metric'
    check (unit_preference in ('metric', 'imperial')),
  active_goal text not null default 'full_body',
  secondary_goals text[] not null default '{}',
  total_xp bigint not null default 0 check (total_xp >= 0),
  streak_count integer not null default 0 check (streak_count >= 0),
  streak_freezes integer not null default 0 check (streak_freezes >= 0),
  under18_mode boolean not null default false,
  parq_completed_at timestamptz,
  parq_has_red_flag boolean not null default false,
  parq_answers jsonb not null default '{}'::jsonb,
  active_pain_tags text[] not null default '{}',
  equipment text[] not null default '{}',
  training_days_per_week smallint not null default 3,
  session_duration_minutes smallint not null default 25,
  showcased_badge_ids text[] not null default '{}',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Athlete profile and onboarding data. One row per authenticated user.';

-- ---------------------------------------------------------------------
-- user_exercise_progress — per-athlete progress on each exercise
-- ---------------------------------------------------------------------

create table if not exists public.user_exercise_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null,
  status public.exercise_status not null default 'locked',
  current_target_sets integer not null default 3,
  current_target_reps integer,
  current_target_hold_seconds integer,
  best_sets integer not null default 0,
  best_reps integer,
  best_hold_seconds integer,
  times_completed integer not null default 0,
  mastery_xp bigint not null default 0,
  skipped_via_test boolean not null default false,
  difficulty_tier public.difficulty_tier not null default 'easy',
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

create index if not exists user_exercise_progress_user_idx
  on public.user_exercise_progress (user_id);

-- ---------------------------------------------------------------------
-- user_badges — earned collectible badges
-- ---------------------------------------------------------------------

create table if not exists public.user_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id text not null,
  exercise_id text not null,
  tier public.difficulty_tier not null default 'easy',
  unlocked_at timestamptz not null default now(),
  is_showcased boolean not null default false,
  primary key (user_id, badge_id)
);

create unique index if not exists user_badges_user_badge_uniq
  on public.user_badges (user_id, badge_id);

create index if not exists user_badges_showcased_idx
  on public.user_badges (user_id) where is_showcased;

-- ---------------------------------------------------------------------
-- xp_events — append-only ledger with an idempotency key
-- ---------------------------------------------------------------------

create table if not exists public.xp_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id text not null,
  amount integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

comment on column public.xp_events.event_id is
  'Idempotency key. A unique (user_id, event_id) guarantees a retried '
  'network request can never double-count XP.';

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_exercise_progress enable row level security;
alter table public.user_badges enable row level security;
alter table public.xp_events enable row level security;

-- profiles ------------------------------------------------------------

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- user_exercise_progress ---------------------------------------------

drop policy if exists "progress_select_own" on public.user_exercise_progress;
create policy "progress_select_own" on public.user_exercise_progress
  for select using (auth.uid() = user_id);

drop policy if exists "progress_insert_own" on public.user_exercise_progress;
create policy "progress_insert_own" on public.user_exercise_progress
  for insert with check (auth.uid() = user_id);

drop policy if exists "progress_update_own" on public.user_exercise_progress;
create policy "progress_update_own" on public.user_exercise_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "progress_delete_own" on public.user_exercise_progress;
create policy "progress_delete_own" on public.user_exercise_progress
  for delete using (auth.uid() = user_id);

-- user_badges ---------------------------------------------------------

drop policy if exists "badges_select_own" on public.user_badges;
create policy "badges_select_own" on public.user_badges
  for select using (auth.uid() = user_id);

drop policy if exists "badges_insert_own" on public.user_badges;
create policy "badges_insert_own" on public.user_badges
  for insert with check (auth.uid() = user_id);

drop policy if exists "badges_update_own" on public.user_badges;
create policy "badges_update_own" on public.user_badges
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "badges_delete_own" on public.user_badges;
create policy "badges_delete_own" on public.user_badges
  for delete using (auth.uid() = user_id);

-- xp_events -----------------------------------------------------------

drop policy if exists "xp_events_select_own" on public.xp_events;
create policy "xp_events_select_own" on public.xp_events
  for select using (auth.uid() = user_id);

drop policy if exists "xp_events_insert_own" on public.xp_events;
create policy "xp_events_insert_own" on public.xp_events
  for insert with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- Trigger: keep profiles.total_xp and streak in step with the ledger
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists progress_touch_updated_at on public.user_exercise_progress;
create trigger progress_touch_updated_at
  before update on public.user_exercise_progress
  for each row execute function public.touch_updated_at();

-- >>>>>>>>>>>>>>>>>> BEGIN supabase/migrations_v4_leaderboards.sql >>>>>>>>>>>>>>>>>>
-- =====================================================================
-- Milestone 4 — Step tracking, anti-cheat, friends & leaderboards
-- ---------------------------------------------------------------------
-- This migration is strictly ADDITIVE: it never drops or rewrites the
-- tables created by `supabase/schema.sql`.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: friend code, calibrated stride, XP timestamp
-- ---------------------------------------------------------------------

alter table public.profiles
  add column if not exists friend_code text,
  add column if not exists calibrated_step_length_cm numeric,
  add column if not exists xp_achieved_at timestamptz default now();

-- Short shareable codes such as `CALI-7K3M`.
create unique index if not exists profiles_friend_code_uniq
  on public.profiles (friend_code)
  where friend_code is not null;

comment on column public.profiles.friend_code is
  'Short shareable handle (e.g. CALI-7K3M) used for friend requests. Never a secret.';
comment on column public.profiles.calibrated_step_length_cm is
  'Athlete-calibrated step length in centimetres. Overrides the height/sex default.';
comment on column public.profiles.xp_achieved_at is
  'Timestamp of the most recent XP gain; used as the leaderboard tie-breaker.';

-- ---------------------------------------------------------------------
-- friendships
-- ---------------------------------------------------------------------

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id),
  constraint friendships_unique_pair unique (requester_id, addressee_id)
);

create index if not exists friendships_addressee_idx
  on public.friendships (addressee_id, status);
create index if not exists friendships_requester_idx
  on public.friendships (requester_id, status);

alter table public.friendships enable row level security;

drop policy if exists "friendships_select_participants" on public.friendships;
create policy "friendships_select_participants" on public.friendships
  for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester" on public.friendships
  for insert to authenticated
  with check (auth.uid() = requester_id);

drop policy if exists "friendships_update_participants" on public.friendships;
create policy "friendships_update_participants" on public.friendships
  for update to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id)
  with check (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_delete_participants" on public.friendships;
create policy "friendships_delete_participants" on public.friendships
  for delete to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- ---------------------------------------------------------------------
-- daily_step_logs — one row per athlete per local calendar day
-- ---------------------------------------------------------------------

create table if not exists public.daily_step_logs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  log_date date not null,
  steps integer not null default 0 check (steps >= 0),
  distance_km numeric,
  source text not null default 'hardware_pedometer'
    check (source in ('hardware_pedometer', 'manual_unavailable')),
  flagged boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create index if not exists daily_step_logs_date_idx
  on public.daily_step_logs (log_date desc);

alter table public.daily_step_logs enable row level security;

drop policy if exists "daily_steps_select_own" on public.daily_step_logs;
create policy "daily_steps_select_own" on public.daily_step_logs
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "daily_steps_insert_own" on public.daily_step_logs;
create policy "daily_steps_insert_own" on public.daily_step_logs
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "daily_steps_update_own" on public.daily_step_logs;
create policy "daily_steps_update_own" on public.daily_step_logs
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "daily_steps_delete_own" on public.daily_step_logs;
create policy "daily_steps_delete_own" on public.daily_step_logs
  for delete to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- Public leaderboard RPC
-- ---------------------------------------------------------------------
-- Returns ONLY: user_id, display_name, country_code, score, achieved_at,
-- showcased_badge_ids, rank_position.
--
-- It deliberately never selects: email, age, height_cm, weight_kg, sex,
-- parq_answers, parq_has_red_flag, under18_mode, active_pain_tags,
-- timezone, equipment, or any other private or health field.
--
-- Ranking is deterministic:
--   1. score DESC
--   2. achieved_at ASC   (earlier achiever wins a tie)
--   3. user_id ASC       (stable final tie-break)
-- ---------------------------------------------------------------------

create or replace function public.get_leaderboard(
  p_scope text default 'global',
  p_window text default 'all_time',
  p_country_code text default null,
  p_user_id uuid default null,
  p_limit integer default 50
)
returns table (
  user_id uuid,
  display_name text,
  country_code text,
  score bigint,
  achieved_at timestamptz,
  showcased_badge_ids text[],
  rank_position bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with scoped as (
    select
      p.id,
      p.display_name,
      p.country_code,
      p.showcased_badge_ids,
      p.xp_achieved_at,
      case
        when p_window = 'weekly' then coalesce((
          select sum(x.amount)
          from public.xp_events x
          where x.user_id = p.id
            and x.created_at >= date_trunc('week', now())
        ), 0)
        else coalesce(p.total_xp, 0)
      end as score
    from public.profiles p
    where p.onboarding_completed = true
      and (
        p_scope = 'global'
        or (
          p_scope = 'national'
          and p_country_code is not null
          and p.country_code = p_country_code
        )
        or (
          p_scope = 'friends'
          and exists (
            select 1
            from public.friendships f
            where f.status = 'accepted'
              and (
                (f.requester_id = p_user_id and f.addressee_id = p.id)
                or (f.addressee_id = p_user_id and f.requester_id = p.id)
              )
          )
        )
      )
  )
  select
    s.id as user_id,
    coalesce(nullif(s.display_name, ''), 'Athlete') as display_name,
    s.country_code,
    s.score,
    coalesce(s.xp_achieved_at, now()) as achieved_at,
    s.showcased_badge_ids,
    row_number() over (
      order by s.score desc, s.xp_achieved_at asc nulls last, s.id asc
    ) as rank_position
  from scoped s
  order by rank_position asc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

revoke all on function public.get_leaderboard(text, text, text, uuid, integer) from public;
grant execute on function public.get_leaderboard(text, text, text, uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Public athlete card RPC (read-only, privacy-safe)
-- ---------------------------------------------------------------------
-- Exposes only: display handle, country, total XP, XP timestamp, streak,
-- and the pinned showcase badge ids.
-- ---------------------------------------------------------------------

create or replace function public.get_public_athlete(
  p_user_id uuid
)
returns table (
  user_id uuid,
  display_name text,
  country_code text,
  total_xp bigint,
  xp_achieved_at timestamptz,
  current_streak integer,
  showcased_badge_ids text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id as user_id,
    coalesce(nullif(p.display_name, ''), 'Athlete') as display_name,
    p.country_code,
    coalesce(p.total_xp, 0) as total_xp,
    coalesce(p.xp_achieved_at, now()) as xp_achieved_at,
    coalesce(p.streak_count, 0) as current_streak,
    p.showcased_badge_ids
  from public.profiles p
  where p.id = p_user_id;
$$;

revoke all on function public.get_public_athlete(uuid) from public;
grant execute on function public.get_public_athlete(uuid) to anon, authenticated;

-- >>>>>>>>>>>>>>>>>> BEGIN supabase/migrations_v5_exercises.sql >>>>>>>>>>>>>>>>>>
-- =====================================================================
-- Milestone 6 — Server-side exercise catalog
-- ---------------------------------------------------------------------
-- The canonical exercise database moves out of the client bundle and into
-- Supabase. This migration is strictly ADDITIVE: it never drops or rewrites
-- the tables created by `supabase/schema.sql`.
--
-- The table is READ-ONLY for regular clients:
--   * authenticated athletes may SELECT (the app caches what it needs),
--   * there is deliberately NO insert / update / delete policy, so only
--     the service role (or an admin running SQL by hand) can change rows.
-- =====================================================================

-- ---------------------------------------------------------------------
-- public.exercises
-- ---------------------------------------------------------------------

create table if not exists public.exercises (
  exercise_id text primary key,
  name text not null,
  movement_pattern text not null,
  level integer not null default 1,
  difficulty_tier text not null default 'easy',
  base_xp integer not null default 10,

  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  equipment_required text[] not null default '{}',
  prerequisite_ids text[] not null default '{}',
  joint_friendly_alt_ids text[] not null default '{}',
  contraindication_tags text[] not null default '{}',

  is_straight_arm_tendon_intensive boolean not null default false,
  age_safe_under_18 boolean not null default true,

  mastery_criteria jsonb not null default '{}'::jsonb,
  skip_test_description text not null default '',
  form_guide jsonb not null default '{}'::jsonb,
  common_mistakes jsonb not null default '[]'::jsonb,
  animation jsonb not null default '{}'::jsonb,

  updated_at timestamptz not null default now()
);

create index if not exists exercises_movement_pattern_idx
  on public.exercises (movement_pattern);
create index if not exists exercises_level_idx
  on public.exercises (level);
create index if not exists exercises_prerequisites_idx
  on public.exercises using gin (prerequisite_ids);

comment on table public.exercises is
  'Canonical exercise catalog. Read-only for authenticated clients; maintained by the service role.';
comment on column public.exercises.mastery_criteria is
  'JSON: { sets, reps, hold_seconds, rest_seconds, tempo }';
comment on column public.exercises.form_guide is
  'JSON: { breathing, setup_steps[], execution_cues[], muscles_to_feel, avoid_feeling }';
comment on column public.exercises.common_mistakes is
  'JSON array: { mistake_id, title, why_it_matters, fix, broken_joints[] }';
comment on column public.exercises.animation is
  'JSON: { view, prop, cycle_ms, highlight_joints[], keyframes[], mistake_animations[] }';

-- ---------------------------------------------------------------------
-- Row Level Security — read-only catalog
-- ---------------------------------------------------------------------

alter table public.exercises enable row level security;

drop policy if exists exercises_select_authenticated on public.exercises;
create policy exercises_select_authenticated
  on public.exercises
  for select
  to authenticated
  using (true);

-- No insert / update / delete policies exist on purpose: a normal client
-- (even an authenticated one) can never modify the catalog. Writes are
-- performed by the service role or by an administrator running the seed
-- script.

-- ---------------------------------------------------------------------
-- Keep `updated_at` honest for service-role writes
-- ---------------------------------------------------------------------

create or replace function public.touch_exercises_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists exercises_touch_updated_at on public.exercises;
create trigger exercises_touch_updated_at
  before update on public.exercises
  for each row
  execute function public.touch_exercises_updated_at();

-- >>>>>>>>>>>>>>>>>> BEGIN supabase/seed_exercises.sql >>>>>>>>>>>>>>>>>>
-- =====================================================================
-- Seed data — public.exercises
-- ---------------------------------------------------------------------
-- Generated by `bun run scripts/generate_exercise_seed.ts` from
-- `supabase/data/exercises.seed.json`. Safe to re-run: every row is upserted.
-- =====================================================================

insert into public.exercises (
  exercise_id,
  name,
  movement_pattern,
  level,
  difficulty_tier,
  base_xp,
  primary_muscles,
  secondary_muscles,
  equipment_required,
  prerequisite_ids,
  joint_friendly_alt_ids,
  contraindication_tags,
  is_straight_arm_tendon_intensive,
  age_safe_under_18,
  mastery_criteria,
  skip_test_description,
  form_guide,
  common_mistakes,
  animation
) values
  (
    'wrist_01_gentle_circles',
    'Gentle Wrist Circles',
    'wrist_prep',
    1,
    'easy',
    15,
    array['wrist_flexors', 'wrist_extensors']::text[],
    array['forearms']::text[],
    array['none']::text[],
    '{}'::text[],
    '{}'::text[],
    '{}'::text[],
    false,
    true,
    '{"sets":2,"reps":10,"hold_seconds":null,"rest_seconds":30,"tempo":"slow_controlled"}'::jsonb,
    'Perform 10 smooth, pain-free circles in each direction with zero clicking or sharp discomfort.',
    '{"breathing":"Breathe normally and keep shoulders relaxed.","setup_steps":["Interlace fingers softly or keep hands in loose fists in front of your chest.","Keep elbows gently bent near your ribs."],"execution_cues":["Trace slow, full circles through the wrists without moving your shoulders.","Reverse direction after completing the target reps."],"muscles_to_feel":"Gentle warmth around the wrists and forearms.","avoid_feeling":"Sharp pinching, numbness, or joint pain."}'::jsonb,
    '[{"mistake_id":"rushing_circles","title":"Spinning wrists too fast","why_it_matters":"Fast momentum skips tight end-ranges where joints need warming up.","fix":"Take about 2 full seconds per circle.","broken_joints":["wrist"]},{"mistake_id":"shrugging_shoulders","title":"Shrugging shoulders up toward ears","why_it_matters":"Creates unnecessary neck tension during a simple warm-up.","fix":"Drop shoulders down and keep elbows steady.","broken_joints":["shoulder","neck"]}]'::jsonb,
    '{"view":"front","prop":"floor","cycle_ms":2200,"highlight_joints":["wrist"],"keyframes":[{"t":0,"shoulder":15,"elbow":85,"wrist":-25,"hip":180,"knee":180},{"t":0.25,"shoulder":15,"elbow":85,"wrist":0,"hip":180,"knee":180},{"t":0.5,"shoulder":15,"elbow":85,"wrist":25,"hip":180,"knee":180},{"t":0.75,"shoulder":15,"elbow":85,"wrist":0,"hip":180,"knee":180},{"t":1,"shoulder":15,"elbow":85,"wrist":-25,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"shrugging_shoulders","highlight_joints":["shoulder","neck"],"override":{"shoulder":35}}]}'::jsonb
  ),
  (
    'wrist_02_quadruped_rocks',
    'Quadruped Wrist Rocks',
    'wrist_prep',
    2,
    'easy',
    15,
    array['wrist_flexors', 'wrist_extensors']::text[],
    array['forearms', 'anterior_deltoid']::text[],
    array['none']::text[],
    array['wrist_01_gentle_circles']::text[],
    array['wrist_01_gentle_circles']::text[],
    array['wrist_pain']::text[],
    false,
    true,
    '{"sets":2,"reps":10,"hold_seconds":null,"rest_seconds":30,"tempo":"2-1-2-0"}'::jsonb,
    'Perform 2 sets of 10 slow forward-and-back rocks on hands and knees with straight elbows and zero wrist pain.',
    '{"breathing":"Inhale gently leaning forward, exhale rocking back.","setup_steps":["Start on hands and knees with wrists directly under shoulders and fingers spread wide.","Grip the floor lightly with your fingertips."],"execution_cues":["Keep elbows locked straight without hyperextending.","Lean forward only until you feel a mild stretch in the wrists, pause 1 second, then rock back."],"muscles_to_feel":"Light stretch in the front of the wrists and forearms.","avoid_feeling":"Pinching at the back of the wrist."}'::jsonb,
    '[{"mistake_id":"bending_elbows","title":"Bending elbows as you lean","why_it_matters":"Removes the controlled load from the wrist joint.","fix":"Keep arms straight and lean only as far as comfortable.","broken_joints":["elbow"]},{"mistake_id":"leaning_too_far","title":"Pushing past pain range","why_it_matters":"Overloads wrist cartilage and developing growth plates.","fix":"Stop just short of discomfort; reduce the lean angle.","broken_joints":["wrist"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2800,"highlight_joints":["wrist"],"keyframes":[{"t":0,"shoulder":-90,"elbow":180,"wrist":90,"hip":90,"knee":90},{"t":0.45,"shoulder":-70,"elbow":180,"wrist":110,"hip":100,"knee":90},{"t":0.65,"shoulder":-70,"elbow":180,"wrist":110,"hip":100,"knee":90},{"t":1,"shoulder":-90,"elbow":180,"wrist":90,"hip":90,"knee":90}],"mistake_animations":[{"mistake_id":"bending_elbows","highlight_joints":["elbow"],"override":{"elbow":145}},{"mistake_id":"leaning_too_far","highlight_joints":["wrist"],"override":{"wrist":130,"shoulder":-55}}]}'::jsonb
  ),
  (
    'wrist_03_scapular_pushup',
    'Scapular Push-ups (Quadruped or Wall)',
    'wrist_prep',
    2,
    'easy',
    15,
    array['serratus_anterior', 'rhomboids']::text[],
    array['middle_trapezius', 'anterior_deltoid']::text[],
    array['none']::text[],
    array['wrist_01_gentle_circles']::text[],
    array['pull_02_wall_slide']::text[],
    array['wrist_pain']::text[],
    false,
    true,
    '{"sets":2,"reps":12,"hold_seconds":null,"rest_seconds":45,"tempo":"2-1-2-1"}'::jsonb,
    'Complete 2 sets of 12 smooth scapular protraction/retraction reps with straight arms and a steady lower back.',
    '{"breathing":"Exhale as you push shoulder blades apart, inhale as you bring them together.","setup_steps":["Start on hands and knees (or hands on a wall if wrists are sensitive).","Keep arms straight and brace your core lightly."],"execution_cues":["Let your chest sink slightly so shoulder blades squeeze together.","Push the floor away so your upper back gently rounds and shoulder blades glide wide."],"muscles_to_feel":"Muscles around the shoulder blades and ribs (serratus anterior).","avoid_feeling":"Lower back arching or elbows bending."}'::jsonb,
    '[{"mistake_id":"bending_elbows","title":"Turning it into a mini push-up","why_it_matters":"Bending the elbows lets triceps take over from the serratus anterior.","fix":"Lock elbows gently and move only through the shoulder blades.","broken_joints":["elbow"]},{"mistake_id":"sagging_lumbar","title":"Arching the lower back instead of moving shoulders","why_it_matters":"Fakes movement without training scapular control.","fix":"Keep ribs gently tucked and pelvis completely still.","broken_joints":["lower_back","hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":["shoulder"],"keyframes":[{"t":0,"shoulder":-90,"elbow":180,"wrist":90,"hip":90,"knee":90},{"t":0.45,"shoulder":-82,"elbow":180,"wrist":90,"hip":90,"knee":90},{"t":0.75,"shoulder":-96,"elbow":180,"wrist":90,"hip":90,"knee":90},{"t":1,"shoulder":-90,"elbow":180,"wrist":90,"hip":90,"knee":90}],"mistake_animations":[{"mistake_id":"bending_elbows","highlight_joints":["elbow"],"override":{"elbow":140}},{"mistake_id":"sagging_lumbar","highlight_joints":["lower_back","hip"],"override":{"hip":115}}]}'::jsonb
  ),
  (
    'push_01_wall_pushup',
    'Wall Push-ups',
    'push',
    1,
    'easy',
    15,
    array['pectoralis_major', 'triceps_brachii']::text[],
    array['anterior_deltoid', 'serratus_anterior', 'rectus_abdominis']::text[],
    array['wall']::text[],
    '{}'::text[],
    array['wrist_03_scapular_pushup']::text[],
    array['wrist_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":15,"hold_seconds":null,"rest_seconds":60,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 controlled sets of 15 full-range wall push-ups keeping a straight body line.',
    '{"breathing":"Inhale leaning toward the wall, exhale pushing back.","setup_steps":["Stand about an arm''s length from a wall with feet hip-width apart.","Place palms flat at chest height, slightly wider than shoulders."],"execution_cues":["Keep elbows angled roughly 45 degrees from your torso.","Lower your chest smoothly toward the wall, pause, then press back to straight arms."],"muscles_to_feel":"Chest, front shoulders, and back of the arms.","avoid_feeling":"Lower back sagging or sharp wrist pinching."}'::jsonb,
    '[{"mistake_id":"hips_sagging","title":"Hips dropping toward the wall first","why_it_matters":"Loses core tension and strains the lower back.","fix":"Squeeze glutes and move your whole body like a rigid board.","broken_joints":["hip","lower_back"]},{"mistake_id":"elbows_flared","title":"Flaring elbows straight out to 90 degrees","why_it_matters":"Increases unnecessary stress on the front of the shoulder.","fix":"Tuck elbows closer to a 45-degree angle.","broken_joints":["shoulder","elbow"]}]'::jsonb,
    '{"view":"side","prop":"wall","cycle_ms":2400,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-75,"elbow":180,"wrist":100,"hip":180,"knee":180},{"t":0.45,"shoulder":-45,"elbow":95,"wrist":90,"hip":180,"knee":180},{"t":0.65,"shoulder":-45,"elbow":95,"wrist":90,"hip":180,"knee":180},{"t":1,"shoulder":-75,"elbow":180,"wrist":100,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"hips_sagging","highlight_joints":["hip","lower_back"],"override":{"hip":152}}]}'::jsonb
  ),
  (
    'push_02_incline_pushup',
    'Incline Push-ups',
    'push',
    2,
    'easy',
    15,
    array['pectoralis_major', 'triceps_brachii']::text[],
    array['anterior_deltoid', 'rectus_abdominis']::text[],
    array['elevated_surface']::text[],
    array['push_01_wall_pushup']::text[],
    array['push_01_wall_pushup']::text[],
    array['wrist_pain', 'shoulder_impingement']::text[],
    false,
    true,
    '{"sets":3,"reps":12,"hold_seconds":null,"rest_seconds":60,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 sets of 12 chest-to-surface reps on a sturdy knee-to-hip-high surface with a straight body line.',
    '{"breathing":"Inhale on the descent, exhale while pressing up.","setup_steps":["Place hands shoulder-width apart on a sturdy bench, counter, or box.","Step feet back until head, hips, and heels form a straight line."],"execution_cues":["Keep elbows angled back at roughly 45 degrees.","Touch your lower chest toward the edge, then press through the full range."],"muscles_to_feel":"Chest, triceps, front shoulders, and braced abs.","avoid_feeling":"Lower back arching or shoulders shrugging up."}'::jsonb,
    '[{"mistake_id":"sagging_hips","title":"Sagging hips / arched lower back","why_it_matters":"Loads the lumbar spine and cuts core activation.","fix":"Tuck your tailbone slightly and tighten your glutes before every rep.","broken_joints":["hip","lower_back"]},{"mistake_id":"head_jutting","title":"Leading down with your chin/head","why_it_matters":"Shortens range of motion and strains the neck.","fix":"Keep your chin gently tucked and aim your chest to the surface.","broken_joints":["neck"]}]'::jsonb,
    '{"view":"side","prop":"box","cycle_ms":2500,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-70,"elbow":180,"wrist":95,"hip":180,"knee":180},{"t":0.45,"shoulder":-35,"elbow":90,"wrist":90,"hip":180,"knee":180},{"t":0.65,"shoulder":-35,"elbow":90,"wrist":90,"hip":180,"knee":180},{"t":1,"shoulder":-70,"elbow":180,"wrist":95,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"sagging_hips","highlight_joints":["hip","lower_back"],"override":{"hip":150}}]}'::jsonb
  ),
  (
    'push_03_knee_pushup',
    'Kneeling Push-ups',
    'push',
    3,
    'medium',
    30,
    array['pectoralis_major', 'triceps_brachii']::text[],
    array['anterior_deltoid', 'rectus_abdominis', 'serratus_anterior']::text[],
    array['none']::text[],
    array['push_02_incline_pushup', 'wrist_02_quadruped_rocks']::text[],
    array['push_02_incline_pushup']::text[],
    array['wrist_pain', 'knee_pain', 'shoulder_impingement']::text[],
    false,
    true,
    '{"sets":3,"reps":12,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 sets of 12 kneeling push-ups with thighs and torso moving together in one straight line.',
    '{"breathing":"Inhale on the way down, exhale pushing back up.","setup_steps":["Kneel on a mat or folded towel with hands just wider than shoulder-width.","Walk knees back so there is a straight line from knees through hips to shoulders."],"execution_cues":["Keep elbows tucked at about 45 degrees from your torso.","Lower your chest smoothly near the floor, then push all the way up."],"muscles_to_feel":"Chest, triceps, shoulders, and abs.","avoid_feeling":"Kneecap bruising (use padding) or lower back arching."}'::jsonb,
    '[{"mistake_id":"hips_bent","title":"Leaving hips bent back over the knees","why_it_matters":"Reduces pressing load and shifts weight backward like a stretch.","fix":"Shift your shoulders directly over your wrists with straight hips.","broken_joints":["hip"]},{"mistake_id":"sagging_hips","title":"Letting lower back arch at the bottom","why_it_matters":"Compresses the lumbar spine.","fix":"Keep glutes squeezed and ribs tucked down.","broken_joints":["lower_back","hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":90},{"t":0.45,"shoulder":-35,"elbow":90,"wrist":90,"hip":180,"knee":90},{"t":0.65,"shoulder":-35,"elbow":90,"wrist":90,"hip":180,"knee":90},{"t":1,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":90}],"mistake_animations":[{"mistake_id":"hips_bent","highlight_joints":["hip"],"override":{"hip":120}},{"mistake_id":"sagging_hips","highlight_joints":["lower_back","hip"],"override":{"hip":152}}]}'::jsonb
  ),
  (
    'push_04_half_pushup',
    'Half Push-ups (Controlled Top Range)',
    'push',
    4,
    'medium',
    30,
    array['pectoralis_major', 'triceps_brachii']::text[],
    array['anterior_deltoid', 'rectus_abdominis', 'quadriceps']::text[],
    array['none']::text[],
    array['push_03_knee_pushup', 'core_02_forearm_plank']::text[],
    array['push_02_incline_pushup']::text[],
    array['wrist_pain', 'shoulder_impingement', 'elbow_tendonitis']::text[],
    false,
    true,
    '{"sets":2,"reps":15,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 2 sets of 15 half-depth push-ups on toes with a rigid plank line and elbows at 90 degrees.',
    '{"breathing":"Inhale descending to halfway, exhale driving back up.","setup_steps":["Set up in a straight-arm plank with hands slightly wider than shoulders.","Brace core, squeeze glutes, and keep heels pushing back."],"execution_cues":["Lower until elbows bend to roughly 90 degrees.","Press smoothly back to full arm extension and protract lightly at the top."],"muscles_to_feel":"Chest, triceps, shoulders, and full-body core tension.","avoid_feeling":"Lower back dipping or shoulder pinching."}'::jsonb,
    '[{"mistake_id":"sagging_hips","title":"Hips sagging toward the floor","why_it_matters":"Shifts stress to the lower back instead of building full-body strength.","fix":"Squeeze glutes and quads as if holding a strong plank.","broken_joints":["hip","lower_back"]},{"mistake_id":"piking_hips","title":"Raising hips into a tent shape","why_it_matters":"Avoids horizontal pressing load and turns reps into a partial pike.","fix":"Keep shoulders, hips, and ankles aligned.","broken_joints":["hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":180},{"t":0.45,"shoulder":-50,"elbow":115,"wrist":90,"hip":180,"knee":180},{"t":0.65,"shoulder":-50,"elbow":115,"wrist":90,"hip":180,"knee":180},{"t":1,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"sagging_hips","highlight_joints":["hip","lower_back"],"override":{"hip":152}},{"mistake_id":"piking_hips","highlight_joints":["hip"],"override":{"hip":140}}]}'::jsonb
  ),
  (
    'push_05_full_pushup',
    'Full Push-ups',
    'push',
    5,
    'medium',
    30,
    array['pectoralis_major', 'triceps_brachii', 'anterior_deltoid']::text[],
    array['serratus_anterior', 'rectus_abdominis', 'gluteus_maximus']::text[],
    array['none']::text[],
    array['push_04_half_pushup', 'wrist_03_scapular_pushup']::text[],
    array['push_02_incline_pushup']::text[],
    array['wrist_pain', 'shoulder_impingement', 'elbow_tendonitis']::text[],
    false,
    true,
    '{"sets":3,"reps":12,"hold_seconds":null,"rest_seconds":90,"tempo":"2-1-1-0"}'::jsonb,
    'Complete 3 strict sets of 12 full chest-to-floor push-ups with elbows tracking at 45 degrees and zero hip sag.',
    '{"breathing":"Inhale on the way down, exhale forcefully as you press up.","setup_steps":["Place hands slightly wider than shoulder-width, fingers spread and gripping the floor.","Squeeze glutes and brace abs into a straight line from heels to head."],"execution_cues":["Keep elbows tracking back at roughly 45 degrees from your ribs.","Lower chest until it nearly touches the floor, then push all the way up."],"muscles_to_feel":"Chest, front shoulders, triceps, and braced abs.","avoid_feeling":"Lower back strain or neck bobbing."}'::jsonb,
    '[{"mistake_id":"sagging_hips","title":"Sagging hips (lower back arch)","why_it_matters":"Shifts load off the core and compresses the lumbar spine.","fix":"Tuck your tailbone slightly and squeeze glutes firmly before descending.","broken_joints":["hip","lower_back"]},{"mistake_id":"flaring_elbows","title":"Flaring elbows out to 90 degrees","why_it_matters":"Increases shoulder impingement risk under volume.","fix":"Keep elbows angled ~45 degrees and forearms vertical.","broken_joints":["shoulder","elbow"]},{"mistake_id":"head_bobbing","title":"Reaching down with your nose instead of chest","why_it_matters":"Trims range of motion and strains the neck.","fix":"Keep chin gently tucked and touch chest toward the floor.","broken_joints":["neck"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":180},{"t":0.45,"shoulder":-35,"elbow":88,"wrist":90,"hip":180,"knee":180},{"t":0.65,"shoulder":-35,"elbow":88,"wrist":90,"hip":180,"knee":180},{"t":1,"shoulder":-75,"elbow":180,"wrist":90,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"sagging_hips","highlight_joints":["hip","lower_back"],"override":{"hip":152}},{"mistake_id":"head_bobbing","highlight_joints":["neck"],"override":{"shoulder":-45}}]}'::jsonb
  ),
  (
    'pull_01_band_pull_apart',
    'Band Pull-aparts',
    'pull',
    1,
    'easy',
    15,
    array['posterior_deltoid', 'middle_trapezius', 'rhomboids']::text[],
    array['rotator_cuff']::text[],
    array['resistance_band']::text[],
    '{}'::text[],
    array['pull_02_wall_slide']::text[],
    '{}'::text[],
    false,
    true,
    '{"sets":3,"reps":15,"hold_seconds":null,"rest_seconds":45,"tempo":"2-1-1-1"}'::jsonb,
    'Perform 3 sets of 15 slow band pull-aparts with zero lower-back arching or shoulder shrugging.',
    '{"breathing":"Exhale as you pull the band apart, inhale returning slowly.","setup_steps":["Hold a light resistance band straight out at chest height, palms facing down.","Stand tall with ribs tucked and glutes lightly engaged."],"execution_cues":["Pull hands apart smoothly by squeezing your shoulder blades together.","Control the band back to the front without letting it snap."],"muscles_to_feel":"Back of the shoulders and upper middle back.","avoid_feeling":"Upper neck shrugging or lower back arching."}'::jsonb,
    '[{"mistake_id":"arching_back","title":"Arching the lower back to pull farther","why_it_matters":"Cheats the rear delts and compresses the lumbar spine.","fix":"Brace your abs and keep your ribcage stacked over your pelvis.","broken_joints":["lower_back","hip"]},{"mistake_id":"shrugging","title":"Shrugging shoulders up toward ears","why_it_matters":"Overworks the upper traps instead of mid traps and rear delts.","fix":"Think about sliding shoulder blades back and slightly down.","broken_joints":["shoulder","neck"]}]'::jsonb,
    '{"view":"front","prop":"floor","cycle_ms":2400,"highlight_joints":["shoulder"],"keyframes":[{"t":0,"shoulder":85,"elbow":175,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":15,"elbow":175,"wrist":180,"hip":180,"knee":180},{"t":0.65,"shoulder":15,"elbow":175,"wrist":180,"hip":180,"knee":180},{"t":1,"shoulder":85,"elbow":175,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"arching_back","highlight_joints":["lower_back"],"override":{"hip":162}}]}'::jsonb
  ),
  (
    'pull_02_wall_slide',
    'Wall Slides',
    'pull',
    1,
    'easy',
    15,
    array['lower_trapezius', 'serratus_anterior']::text[],
    array['rotator_cuff', 'middle_trapezius']::text[],
    array['wall']::text[],
    '{}'::text[],
    array['pull_01_band_pull_apart']::text[],
    array['shoulder_impingement']::text[],
    false,
    true,
    '{"sets":2,"reps":10,"hold_seconds":null,"rest_seconds":45,"tempo":"3-1-2-0"}'::jsonb,
    'Perform 2 sets of 10 slow wall slides keeping lower back flat against the wall.',
    '{"breathing":"Exhale slowly sliding arms overhead, inhale lowering back down.","setup_steps":["Stand with upper back and head against a wall, feet slightly forward.","Bend knees gently so your lower back rests comfortably near the wall."],"execution_cues":["Place elbows and backs of hands as close to the wall as comfortable.","Slide arms upward smoothly without flaring your ribs."],"muscles_to_feel":"Lower shoulder-blade area and light shoulder stretch.","avoid_feeling":"Pinching at the top of the shoulder."}'::jsonb,
    '[{"mistake_id":"rib_flare","title":"Flaring ribs and arching off the wall","why_it_matters":"Fakes overhead mobility using the lower back.","fix":"Stop sliding upward before your ribs lift off the wall.","broken_joints":["lower_back"]}]'::jsonb,
    '{"view":"front","prop":"wall","cycle_ms":3000,"highlight_joints":["shoulder"],"keyframes":[{"t":0,"shoulder":35,"elbow":90,"wrist":180,"hip":170,"knee":165},{"t":0.5,"shoulder":135,"elbow":150,"wrist":180,"hip":170,"knee":165},{"t":1,"shoulder":35,"elbow":90,"wrist":180,"hip":170,"knee":165}],"mistake_animations":[{"mistake_id":"rib_flare","highlight_joints":["lower_back"],"override":{"hip":150}}]}'::jsonb
  ),
  (
    'pull_03_incline_row',
    'Incline Inverted Rows',
    'pull',
    2,
    'easy',
    15,
    array['latissimus_dorsi', 'rhomboids', 'middle_trapezius']::text[],
    array['biceps_brachii', 'brachialis', 'posterior_deltoid']::text[],
    array['pullup_bar']::text[],
    array['pull_02_wall_slide']::text[],
    array['pull_01_band_pull_apart']::text[],
    array['elbow_tendonitis', 'shoulder_impingement']::text[],
    false,
    true,
    '{"sets":3,"reps":12,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-1-1"}'::jsonb,
    'Perform 3 sets of 12 full chest-to-bar incline rows with a rigid body line and brief pause at the top.',
    '{"breathing":"Exhale pulling chest to the bar, inhale lowering under control.","setup_steps":["Use a chest-high bar or low rings; grip shoulder-width apart.","Walk feet slightly forward so your body stays straight at an incline."],"execution_cues":["Initiate the pull by squeezing shoulder blades back and down.","Pull elbows back past your torso until your chest approaches the bar."],"muscles_to_feel":"Upper back, lats, and biceps.","avoid_feeling":"Lower back sagging or wrists bending awkwardly."}'::jsonb,
    '[{"mistake_id":"hips_sagging","title":"Hips dropping down during the pull","why_it_matters":"Shortens range of motion and loses full-body tension.","fix":"Squeeze glutes and keep a straight line from heels to shoulders.","broken_joints":["hip","lower_back"]},{"mistake_id":"neck_craned","title":"Jutting the chin up to reach the bar","why_it_matters":"Creates fake range of motion and strains the neck.","fix":"Keep head neutral and bring your chest toward the bar.","broken_joints":["neck"]}]'::jsonb,
    '{"view":"side","prop":"bar","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-75,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":-25,"elbow":85,"wrist":180,"hip":180,"knee":180},{"t":0.65,"shoulder":-25,"elbow":85,"wrist":180,"hip":180,"knee":180},{"t":1,"shoulder":-75,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"hips_sagging","highlight_joints":["hip","lower_back"],"override":{"hip":150}}]}'::jsonb
  ),
  (
    'pull_04_dead_hang',
    'Active/Passive Bar Dead Hang',
    'pull',
    2,
    'easy',
    15,
    array['forearms', 'grip']::text[],
    array['latissimus_dorsi', 'shoulder_stabilizers']::text[],
    array['pullup_bar']::text[],
    '{}'::text[],
    array['pull_01_band_pull_apart']::text[],
    array['shoulder_impingement', 'elbow_tendonitis']::text[],
    false,
    true,
    '{"sets":3,"reps":null,"hold_seconds":30,"rest_seconds":60,"tempo":"isometric"}'::jsonb,
    'Hold a calm, pain-free bar hang for 3 sets of 30 seconds with a full thumb-wrapped grip.',
    '{"breathing":"Take slow, deep belly breaths while hanging.","setup_steps":["Grip the bar shoulder-width apart with thumbs wrapped around.","Step off gently into a hang—keep toes on a box if shoulders feel tight."],"execution_cues":["Avoid swinging by keeping core lightly braced.","Step down softly when time ends rather than dropping suddenly."],"muscles_to_feel":"Grip/forearms and a gentle lengthening through the sides.","avoid_feeling":"Pinching inside the shoulder or sharp elbow pain."}'::jsonb,
    '[{"mistake_id":"swinging_body","title":"Swinging or flailing feet","why_it_matters":"Adds jerky torque to shoulders and grip.","fix":"Settle into a still hang before starting your timer.","broken_joints":["hip","shoulder"]}]'::jsonb,
    '{"view":"side","prop":"bar","cycle_ms":2000,"highlight_joints":["wrist","shoulder"],"keyframes":[{"t":0,"shoulder":-175,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.5,"shoulder":-175,"elbow":180,"wrist":180,"hip":176,"knee":175},{"t":1,"shoulder":-175,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"swinging_body","highlight_joints":["hip"],"override":{"hip":148}}]}'::jsonb
  ),
  (
    'pull_05_scapular_pull',
    'Scapular Pull-ups',
    'pull',
    3,
    'medium',
    30,
    array['lower_trapezius', 'latissimus_dorsi']::text[],
    array['forearms', 'grip', 'rhomboids']::text[],
    array['pullup_bar']::text[],
    array['pull_04_dead_hang', 'pull_02_wall_slide']::text[],
    array['pull_03_incline_row']::text[],
    array['shoulder_impingement', 'elbow_tendonitis']::text[],
    false,
    true,
    '{"sets":3,"reps":10,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-2-1"}'::jsonb,
    'Perform 3 sets of 10 smooth scapular pulls with straight elbows and a 1-second pause at the top.',
    '{"breathing":"Exhale drawing shoulders down, inhale returning smoothly to a hang.","setup_steps":["Hang from a pull-up bar with straight arms and thumbs wrapped.","Brace your abs lightly so legs stay calm."],"execution_cues":["Pull shoulder blades down away from your ears so your chest rises slightly.","Hold 1 second with straight elbows, then lower under control."],"muscles_to_feel":"Lats under the armpits and lower shoulder blades.","avoid_feeling":"Bending the elbows to cheat the lift."}'::jsonb,
    '[{"mistake_id":"bending_elbows","title":"Bending elbows instead of moving shoulder blades","why_it_matters":"Turns a scapular drill into a mini bicep pull.","fix":"Keep arms straight and move only through the shoulders.","broken_joints":["elbow"]}]'::jsonb,
    '{"view":"side","prop":"bar","cycle_ms":2400,"highlight_joints":["shoulder"],"keyframes":[{"t":0,"shoulder":-178,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":-162,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.65,"shoulder":-162,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":1,"shoulder":-178,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"bending_elbows","highlight_joints":["elbow"],"override":{"elbow":145}}]}'::jsonb
  ),
  (
    'core_01_dead_bug',
    'Dead Bug',
    'core',
    1,
    'easy',
    15,
    array['transverse_abdominis', 'rectus_abdominis']::text[],
    array['iliopsoas', 'internal_obliques']::text[],
    array['none']::text[],
    '{}'::text[],
    '{}'::text[],
    '{}'::text[],
    false,
    true,
    '{"sets":3,"reps":8,"hold_seconds":null,"rest_seconds":45,"tempo":"2-1-2-0"}'::jsonb,
    'Perform 3 sets of 8 slow alternating reps per side with your lower back staying flat against the floor.',
    '{"breathing":"Exhale slowly as arm and leg extend away; inhale returning to center.","setup_steps":["Lie on your back with arms straight up toward the ceiling and knees bent at 90 degrees over hips.","Gently press your lower back flat against the floor."],"execution_cues":["Slowly extend one leg and the opposite arm toward the floor.","Stop before your lower back lifts off the mat, then return smoothly."],"muscles_to_feel":"Deep front core working to keep your back flat.","avoid_feeling":"Lower back arching or neck straining."}'::jsonb,
    '[{"mistake_id":"lower_back_arch","title":"Lower back popping up off the floor","why_it_matters":"Means the hip flexors took over from deep core control.","fix":"Only extend the leg halfway until you can keep your back flat.","broken_joints":["lower_back","hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2800,"highlight_joints":["lower_back"],"keyframes":[{"t":0,"shoulder":-90,"elbow":180,"wrist":180,"hip":90,"knee":90},{"t":0.5,"shoulder":-160,"elbow":180,"wrist":180,"hip":165,"knee":170},{"t":1,"shoulder":-90,"elbow":180,"wrist":180,"hip":90,"knee":90}],"mistake_animations":[{"mistake_id":"lower_back_arch","highlight_joints":["lower_back"],"override":{"hip":185}}]}'::jsonb
  ),
  (
    'core_02_forearm_plank',
    'Forearm Plank',
    'core',
    2,
    'easy',
    15,
    array['rectus_abdominis', 'transverse_abdominis']::text[],
    array['gluteus_maximus', 'anterior_deltoid', 'quadriceps']::text[],
    array['none']::text[],
    array['core_01_dead_bug']::text[],
    array['core_01_dead_bug']::text[],
    array['shoulder_impingement', 'lower_back_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":null,"hold_seconds":45,"rest_seconds":60,"tempo":"isometric"}'::jsonb,
    'Hold a rigid forearm plank for 3 sets of 45 seconds with flat hips and steady breathing.',
    '{"breathing":"Keep breathing steadily—never hold your breath.","setup_steps":["Rest on your forearms with elbows directly under your shoulders.","Step feet back and tuck your tailbone lightly."],"execution_cues":["Push the floor away gently through your forearms.","Squeeze abs, glutes, and quads to maintain one straight line."],"muscles_to_feel":"Front abs, glutes, and steady shoulder support.","avoid_feeling":"Lower back pinching or hips drooping."}'::jsonb,
    '[{"mistake_id":"hips_sagging","title":"Hips dipping toward the floor","why_it_matters":"Overloads the lower back once abs fatigue.","fix":"End the set as soon as you cannot keep your tailbone tucked.","broken_joints":["hip","lower_back"]},{"mistake_id":"hips_too_high","title":"Piking hips high in the air","why_it_matters":"Takes tension off the abs.","fix":"Lower hips in line with shoulders and ankles.","broken_joints":["hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2000,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-90,"elbow":90,"wrist":180,"hip":180,"knee":180},{"t":0.5,"shoulder":-90,"elbow":90,"wrist":180,"hip":179,"knee":180},{"t":1,"shoulder":-90,"elbow":90,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"hips_sagging","highlight_joints":["hip","lower_back"],"override":{"hip":150}},{"mistake_id":"hips_too_high","highlight_joints":["hip"],"override":{"hip":140}}]}'::jsonb
  ),
  (
    'core_03_side_plank',
    'Side Plank (Knees or Feet)',
    'core',
    3,
    'medium',
    30,
    array['internal_obliques', 'external_obliques', 'quadratus_lumborum']::text[],
    array['gluteus_medius', 'anterior_deltoid']::text[],
    array['none']::text[],
    array['core_02_forearm_plank']::text[],
    array['core_01_dead_bug']::text[],
    array['shoulder_impingement']::text[],
    false,
    true,
    '{"sets":2,"reps":null,"hold_seconds":30,"rest_seconds":60,"tempo":"isometric"}'::jsonb,
    'Hold a straight side plank for 30 seconds per side with hips lifted and torso square.',
    '{"breathing":"Steady, controlled breaths throughout the hold.","setup_steps":["Lie on your side with elbow directly beneath your shoulder.","Stack feet (easier: bend knees to start from a short lever)."],"execution_cues":["Lift hips until your body forms a straight diagonal line.","Keep shoulders stacked and don''t let the top hip roll forward."],"muscles_to_feel":"Lower side waist (obliques) and side hip.","avoid_feeling":"Top shoulder collapsing toward your ear."}'::jsonb,
    '[{"mistake_id":"hip_drop","title":"Bottom hip sagging toward the mat","why_it_matters":"Reduces oblique work and loads the shoulder passively.","fix":"Push the floor away with the forearm and lift your waist higher.","broken_joints":["hip"]}]'::jsonb,
    '{"view":"front","prop":"floor","cycle_ms":2000,"highlight_joints":["hip"],"keyframes":[{"t":0,"shoulder":-90,"elbow":90,"wrist":180,"hip":180,"knee":180},{"t":0.5,"shoulder":-90,"elbow":90,"wrist":180,"hip":179,"knee":180},{"t":1,"shoulder":-90,"elbow":90,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"hip_drop","highlight_joints":["hip"],"override":{"hip":148}}]}'::jsonb
  ),
  (
    'core_04_hollow_body_tuck',
    'Hollow Body Tuck Hold',
    'core',
    4,
    'medium',
    30,
    array['rectus_abdominis', 'transverse_abdominis']::text[],
    array['iliopsoas', 'quadriceps']::text[],
    array['none']::text[],
    array['core_02_forearm_plank']::text[],
    array['core_01_dead_bug']::text[],
    array['lower_back_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":null,"hold_seconds":30,"rest_seconds":60,"tempo":"isometric"}'::jsonb,
    'Hold a smooth hollow tuck for 3 sets of 30 seconds with zero gap under your lower back.',
    '{"breathing":"Take shallow, steady breaths while keeping abs braced.","setup_steps":["Lie on your back, tuck knees in above your hips, and press lower back firmly into the floor.","Reach arms forward alongside your thighs."],"execution_cues":["Curl your shoulder blades slightly off the floor.","Keep your tailbone slightly tucked so lower back stays glued to the mat."],"muscles_to_feel":"Deep front abs creating a gentle curved banana shape.","avoid_feeling":"Lower back lifting off the floor or neck cramping."}'::jsonb,
    '[{"mistake_id":"back_arch","title":"Lower back lifting off the mat","why_it_matters":"Loses the entire purpose of hollow-body tension.","fix":"Tuck knees closer to your chest until your lower back presses flat again.","broken_joints":["lower_back"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2000,"highlight_joints":["lower_back"],"keyframes":[{"t":0,"shoulder":-45,"elbow":180,"wrist":180,"hip":80,"knee":90},{"t":0.5,"shoulder":-45,"elbow":180,"wrist":180,"hip":78,"knee":90},{"t":1,"shoulder":-45,"elbow":180,"wrist":180,"hip":80,"knee":90}],"mistake_animations":[{"mistake_id":"back_arch","highlight_joints":["lower_back"],"override":{"hip":115}}]}'::jsonb
  ),
  (
    'legs_01_glute_bridge',
    'Glute Bridge',
    'legs',
    1,
    'easy',
    15,
    array['gluteus_maximus', 'hamstrings']::text[],
    array['spinal_erectors', 'rectus_abdominis']::text[],
    array['none']::text[],
    '{}'::text[],
    '{}'::text[],
    '{}'::text[],
    false,
    true,
    '{"sets":3,"reps":15,"hold_seconds":null,"rest_seconds":60,"tempo":"2-1-1-1"}'::jsonb,
    'Perform 3 sets of 15 controlled glute bridges pausing 1 second at the top without arching the lower back.',
    '{"breathing":"Exhale squeezing hips up, inhale lowering gently.","setup_steps":["Lie on your back with knees bent and feet flat, hip-width apart.","Arms rest comfortably beside your hips."],"execution_cues":["Drive through your heels to lift hips until knees, hips, and shoulders form a straight line.","Squeeze glutes at the top for 1 second before lowering."],"muscles_to_feel":"Glutes and back of thighs.","avoid_feeling":"Pinching in the lower back."}'::jsonb,
    '[{"mistake_id":"hyperextending_back","title":"Over-arching the lower back at the top","why_it_matters":"Trades glute activation for lumbar compression.","fix":"Stop once hips align with knees and shoulders; tuck tailbone slightly.","broken_joints":["lower_back","hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":["hip"],"keyframes":[{"t":0,"shoulder":0,"elbow":180,"wrist":180,"hip":115,"knee":75},{"t":0.45,"shoulder":0,"elbow":180,"wrist":180,"hip":180,"knee":90},{"t":0.65,"shoulder":0,"elbow":180,"wrist":180,"hip":180,"knee":90},{"t":1,"shoulder":0,"elbow":180,"wrist":180,"hip":115,"knee":75}],"mistake_animations":[{"mistake_id":"hyperextending_back","highlight_joints":["lower_back"],"override":{"hip":200}}]}'::jsonb
  ),
  (
    'legs_02_assisted_squat',
    'Box / Assisted Sit-to-Stand Squat',
    'legs',
    1,
    'easy',
    15,
    array['quadriceps', 'gluteus_maximus']::text[],
    array['adductors', 'hamstrings']::text[],
    array['elevated_surface']::text[],
    '{}'::text[],
    array['legs_01_glute_bridge']::text[],
    array['knee_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":12,"hold_seconds":null,"rest_seconds":60,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 sets of 12 smooth sit-to-stand reps touching a chair lightly without collapsing backward.',
    '{"breathing":"Inhale sitting back toward the chair, exhale standing tall.","setup_steps":["Stand just in front of a sturdy chair with feet slightly wider than hip-width.","Toes point out slightly for comfortable hip depth."],"execution_cues":["Push hips back and bend knees so knees track in line with your toes.","Tap the surface lightly and stand smoothly back up."],"muscles_to_feel":"Front thighs (quads) and glutes.","avoid_feeling":"Sharp pain inside the knee or heels lifting off the floor."}'::jsonb,
    '[{"mistake_id":"collapsing_down","title":"Plopping down hard onto the chair","why_it_matters":"Skips the eccentric strengthening phase.","fix":"Control the last few inches like you''re hovering over a glass seat.","broken_joints":["knee","hip"]}]'::jsonb,
    '{"view":"side","prop":"box","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-10,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":-75,"elbow":180,"wrist":180,"hip":80,"knee":100},{"t":0.65,"shoulder":-75,"elbow":180,"wrist":180,"hip":80,"knee":100},{"t":1,"shoulder":-10,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"collapsing_down","highlight_joints":["knee"],"override":{"hip":75,"knee":75}}]}'::jsonb
  ),
  (
    'legs_03_bodyweight_squat',
    'Bodyweight Squat',
    'legs',
    2,
    'easy',
    15,
    array['quadriceps', 'gluteus_maximus']::text[],
    array['adductors', 'hamstrings', 'spinal_erectors']::text[],
    array['none']::text[],
    array['legs_02_assisted_squat']::text[],
    array['legs_01_glute_bridge']::text[],
    array['knee_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":15,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 sets of 15 controlled full-foot bodyweight squats with knees tracking over toes and chest proud.',
    '{"breathing":"Inhale on the way down, exhale standing back up.","setup_steps":["Stand shoulder-width apart with toes turned out 10–25 degrees.","Keep weight spread evenly across heel, big toe, and pinky toe."],"execution_cues":["Sit back and down between your hips while keeping your chest lifted.","Drive evenly through both feet to stand fully tall."],"muscles_to_feel":"Quads, glutes, and inner thighs.","avoid_feeling":"Knees caving inward or heels rising."}'::jsonb,
    '[{"mistake_id":"heels_lifting","title":"Weight shifting onto toes with heels lifting","why_it_matters":"Overloads the knees and reduces stability.","fix":"Slow down, limit depth to where heels stay flat, and work ankle mobility.","broken_joints":["knee"]},{"mistake_id":"rounding_back","title":"Folding torso steeply forward","why_it_matters":"Reduces leg drive and stresses the lower back.","fix":"Reach arms forward for counterbalance and keep chest upright.","broken_joints":["lower_back","hip"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-10,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":-120,"elbow":180,"wrist":180,"hip":70,"knee":95},{"t":0.65,"shoulder":-120,"elbow":180,"wrist":180,"hip":70,"knee":95},{"t":1,"shoulder":-10,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"rounding_back","highlight_joints":["lower_back"],"override":{"hip":50}}]}'::jsonb
  ),
  (
    'legs_04_tibialis_raise',
    'Wall Tibialis Raise',
    'legs',
    2,
    'easy',
    15,
    array['tibialis_anterior']::text[],
    array['ankle_stabilizers']::text[],
    array['wall']::text[],
    '{}'::text[],
    '{}'::text[],
    '{}'::text[],
    false,
    true,
    '{"sets":2,"reps":15,"hold_seconds":null,"rest_seconds":45,"tempo":"2-1-2-0"}'::jsonb,
    'Perform 2 sets of 15 controlled shin raises with back resting flat against the wall.',
    '{"breathing":"Steady breathing throughout.","setup_steps":["Lean your upper back and glutes against a wall with heels 1–2 feet forward.","Keep legs straight without locking knees hard."],"execution_cues":["Pull your toes smoothly upward toward your shins.","Pause 1 second at the top, then lower toes with control."],"muscles_to_feel":"Front of the shins.","avoid_feeling":"Lower back strain or jerky ankle drops."}'::jsonb,
    '[{"mistake_id":"bending_knees","title":"Bending knees to lift toes","why_it_matters":"Takes work away from the tibialis anterior.","fix":"Keep legs straight and step feet slightly closer to the wall if too hard.","broken_joints":["knee"]}]'::jsonb,
    '{"view":"side","prop":"wall","cycle_ms":2400,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":0,"elbow":180,"wrist":180,"hip":175,"knee":180},{"t":0.5,"shoulder":0,"elbow":180,"wrist":180,"hip":175,"knee":180},{"t":1,"shoulder":0,"elbow":180,"wrist":180,"hip":175,"knee":180}],"mistake_animations":[{"mistake_id":"bending_knees","highlight_joints":["knee"],"override":{"knee":150}}]}'::jsonb
  ),
  (
    'legs_05_split_squat',
    'Split Squat',
    'legs',
    3,
    'medium',
    30,
    array['quadriceps', 'gluteus_maximus', 'gluteus_medius']::text[],
    array['hamstrings', 'adductors']::text[],
    array['none']::text[],
    array['legs_03_bodyweight_squat']::text[],
    array['legs_01_glute_bridge']::text[],
    array['knee_pain']::text[],
    false,
    true,
    '{"sets":3,"reps":10,"hold_seconds":null,"rest_seconds":75,"tempo":"2-1-1-0"}'::jsonb,
    'Perform 3 sets of 10 balanced split squats per leg with the front knee tracking over toes and upright torso.',
    '{"breathing":"Inhale lowering vertically, exhale pushing up through the front foot.","setup_steps":["Take a comfortable staggered stance (back heel lifted, feet hip-width side-to-side).","Hold a wall lightly if needed for balance."],"execution_cues":["Lower your back knee straight down toward the floor with control.","Drive upward through the whole front foot."],"muscles_to_feel":"Front thigh, glute, and outer hip stabilizers.","avoid_feeling":"Front knee collapsing inward or bouncing the back knee off the floor."}'::jsonb,
    '[{"mistake_id":"leaning_too_far","title":"Tipping forward over the front knee","why_it_matters":"Reduces balance and shifts load unevenly.","fix":"Keep your torso tall and move straight up and down like an elevator.","broken_joints":["lower_back","knee"]}]'::jsonb,
    '{"view":"side","prop":"floor","cycle_ms":2600,"highlight_joints":[],"keyframes":[{"t":0,"shoulder":-5,"elbow":180,"wrist":180,"hip":180,"knee":180},{"t":0.45,"shoulder":-100,"elbow":180,"wrist":180,"hip":78,"knee":100},{"t":0.65,"shoulder":-100,"elbow":180,"wrist":180,"hip":78,"knee":100},{"t":1,"shoulder":-5,"elbow":180,"wrist":180,"hip":180,"knee":180}],"mistake_animations":[{"mistake_id":"leaning_too_far","highlight_joints":["lower_back","knee"],"override":{"hip":60}}]}'::jsonb
  )

on conflict (exercise_id) do update set
  name = excluded.name,
  movement_pattern = excluded.movement_pattern,
  level = excluded.level,
  difficulty_tier = excluded.difficulty_tier,
  base_xp = excluded.base_xp,
  primary_muscles = excluded.primary_muscles,
  secondary_muscles = excluded.secondary_muscles,
  equipment_required = excluded.equipment_required,
  prerequisite_ids = excluded.prerequisite_ids,
  joint_friendly_alt_ids = excluded.joint_friendly_alt_ids,
  contraindication_tags = excluded.contraindication_tags,
  is_straight_arm_tendon_intensive = excluded.is_straight_arm_tendon_intensive,
  age_safe_under_18 = excluded.age_safe_under_18,
  mastery_criteria = excluded.mastery_criteria,
  skip_test_description = excluded.skip_test_description,
  form_guide = excluded.form_guide,
  common_mistakes = excluded.common_mistakes,
  animation = excluded.animation
;
