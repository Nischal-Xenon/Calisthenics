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
