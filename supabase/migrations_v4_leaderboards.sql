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
