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
