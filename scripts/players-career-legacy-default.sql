-- Issue #43: players.career_legacy defaulted to 70, so a player inserted without it
-- (scripts/import-missing-roster-players.py before this fix) silently got a
-- "Franchise Legend" legacy, and star power computed from it. 88 rookies and
-- second-year players were stored that way on 2026-11-24.
--
-- Drop the default so a missed computation stays null. The column is already
-- nullable; the app shows a null legacy as "—" and leaves it out of the Career
-- Legacy ranking. Run in the Supabase SQL editor. Safe to run more than once.

alter table public.players
  alter column career_legacy drop default;

-- Check: column_default should be null.
select column_name, column_default, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'players'
  and column_name = 'career_legacy';
