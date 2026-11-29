-- Reverse of 20261129130000_hod_fan_engagement.sql. Functions first: they reference the tables.

drop function if exists public.hod_potm_promote(uuid, text);
drop function if exists public.hod_my_predictions(uuid, text);
drop function if exists public.hod_my_leaderboard(uuid, text);
drop function if exists public.hod_leaderboard(uuid);
drop function if exists public.hod_potm_winners(uuid);
drop function if exists public.hod_potm_tally(uuid);
drop function if exists public.hod_prediction_points(smallint, smallint, smallint, smallint);

drop table if exists public.hod_predictions;
drop table if exists public.hod_prediction_entrants;
drop table if exists public.hod_potm_votes;
drop table if exists public.hod_potm_nominees;
drop table if exists public.hod_potm_ballots;

alter table public.hod_matches drop column if exists photo_url;

delete from public.feature_flags where key = 'hod_fan';
