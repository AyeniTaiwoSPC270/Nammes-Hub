-- Reverse of 20261129120000_hod_games.sql. Dropping the tables cascades their policies, triggers and
-- indexes; the two touch functions are not table-owned, so they are dropped explicitly.

drop table if exists public.hod_sponsors;
drop table if exists public.hod_placements;
drop table if exists public.hod_matches;
drop table if exists public.hod_players;
drop table if exists public.hod_teams;
drop table if exists public.hod_sports;
drop table if exists public.hod_editions;

drop function if exists public.touch_hod_match();
drop function if exists public.touch_hod_updated_at();

delete from public.feature_flags where key = 'hod_games';
