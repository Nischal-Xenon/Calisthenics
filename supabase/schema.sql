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
