-- Reverse of 20261129140000_hod_match_centre.sql. Nothing here is referenced by another table, so a
-- plain drop order is enough; the columns go last because the trigger on hod_matches does not read them.
drop table if exists public.hod_match_events;

alter table public.hod_matches
  drop constraint if exists hod_matches_clock_started,
  drop column if exists clock_added_minutes,
  drop column if exists clock_running,
  drop column if exists clock_started_at,
  drop column if exists clock_offset_seconds,
  drop column if exists clock_period;

alter table public.hod_sports
  drop constraint if exists hod_sports_clock_pair,
  drop column if exists clock_minutes,
  drop column if exists clock_periods;
