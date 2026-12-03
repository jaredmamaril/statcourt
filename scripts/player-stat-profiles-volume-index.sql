-- Era-relative three-point volume for the shooting rating (fix/shooting-rating).
-- Run once in the Supabase SQL editor. Adds one nullable column and changes no data;
-- scripts/calculate-player-stat-profiles.py fills it from player_season_stats totals.
--
-- three_point_volume_index: the profile's three-point attempts divided by what an
-- average player attempted over the same seasons and games (league 3PA per player-game,
-- season by season). 1.0 = league average for his era; Reggie Miller's career is about
-- 4.0, a non-shooting center about 0.1. NULL when threes weren't tracked (before 1979-80).

alter table public.player_stat_profiles
  add column if not exists three_point_volume_index numeric;

comment on column public.player_stat_profiles.three_point_volume_index is
  'Three-point attempts / (league 3PA per player-game x games), season by season, for the profile''s seasons. 1.0 = league average for the era. NULL before threes were tracked.';
