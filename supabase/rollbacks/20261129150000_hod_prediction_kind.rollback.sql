-- Roll back the per-sport prediction shape. Re-apply 20261129130000_hod_fan_engagement.sql afterwards to
-- restore the scoreline-only grading functions this removes.
drop function if exists public.hod_prediction_points(text, text, numeric, numeric, numeric, numeric);
drop function if exists public.hod_prediction_points(text, text, smallint, smallint, smallint, smallint);
drop function if exists public.hod_my_predictions(uuid, text);

alter table public.hod_predictions drop constraint if exists hod_predictions_shape;
alter table public.hod_predictions drop column if exists pick;

-- A pick-only row has no scoreline to put back, so it cannot survive the column returning to not null.
delete from public.hod_predictions where home_score is null or away_score is null;
alter table public.hod_predictions
  alter column home_score set not null,
  alter column away_score set not null;

alter table public.hod_sports drop column if exists prediction_kind;
