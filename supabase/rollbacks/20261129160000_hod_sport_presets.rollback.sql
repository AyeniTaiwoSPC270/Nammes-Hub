-- Reverse of 20261129160000_hod_sport_presets.sql.
--
-- The two new tables go first: the segments and stat rows reference hod_matches, so dropping them before
-- the score type is narrowed keeps the drop order trivial. Shrinking `numeric(6,1)` back to `smallint`
-- only succeeds while every result is whole, so a chess 3.5-1.5 row has to be corrected before this runs.
drop table if exists public.hod_match_player_stats;
drop table if exists public.hod_match_segments;

alter table public.hod_matches
  alter column home_score type smallint,
  alter column away_score type smallint;

alter table public.hod_sports
  drop constraint if exists hod_sports_preset_length,
  drop column if exists preset;
