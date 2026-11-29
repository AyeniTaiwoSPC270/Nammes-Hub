-- Back to a scoreline-only prediction. The two scoreboards are restored to the bodies from
-- 20261129150000 before the columns go: a function that reads a dropped column would fail on every read.

create or replace function public.hod_leaderboard(p_edition uuid)
returns table (nickname text, level smallint, points int, exacts int, played int, "position" int)
language sql
stable
security definer
set search_path = public
as $$
  with scored as (
    select
      p.entrant_id,
      public.hod_prediction_points(
        s.prediction_kind, p.pick, p.home_score, p.away_score, m.home_score, m.away_score
      ) as pts
    from public.hod_predictions p
    join public.hod_matches m on m.id = p.match_id
    join public.hod_sports s on s.id = m.sport_id
    where s.edition_id = p_edition and m.status = 'final'
  ),
  totals as (
    select
      e.id,
      e.nickname,
      e.level,
      e.created_at,
      coalesce(sum(scored.pts), 0)::int as points,
      count(*) filter (where scored.pts = 3)::int as exacts,
      count(scored.entrant_id)::int as played
    from public.hod_prediction_entrants e
    left join scored on scored.entrant_id = e.id
    where e.edition_id = p_edition
      and not e.hidden
      and (public.is_admin() or coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false))
    group by e.id
  )
  select
    nickname, level, points, exacts, played,
    (row_number() over (order by points desc, exacts desc, created_at asc))::int as "position"
  from totals
  order by points desc, exacts desc, created_at asc
$$;

create or replace function public.hod_my_leaderboard(p_edition uuid, p_device_hash text)
returns table (nickname text, level smallint, points int, exacts int, played int, "position" int)
language sql
stable
security definer
set search_path = public
as $$
  with scored as (
    select
      p.entrant_id,
      public.hod_prediction_points(
        s.prediction_kind, p.pick, p.home_score, p.away_score, m.home_score, m.away_score
      ) as pts
    from public.hod_predictions p
    join public.hod_matches m on m.id = p.match_id
    join public.hod_sports s on s.id = m.sport_id
    where s.edition_id = p_edition and m.status = 'final'
  ),
  totals as (
    select
      e.id, e.nickname, e.level, e.device_hash, e.created_at,
      coalesce(sum(scored.pts), 0)::int as points,
      count(*) filter (where scored.pts = 3)::int as exacts,
      count(scored.entrant_id)::int as played
    from public.hod_prediction_entrants e
    left join scored on scored.entrant_id = e.id
    where e.edition_id = p_edition
      and not e.hidden
      and (public.is_admin() or coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false))
    group by e.id
  ),
  ranked as (
    select *, (row_number() over (order by points desc, exacts desc, created_at asc))::int as "position"
    from totals
  )
  select nickname, level, points, exacts, played, "position"
  from ranked
  where device_hash = p_device_hash
$$;

drop function if exists public.hod_my_predictions(uuid, text);

create or replace function public.hod_my_predictions(p_edition uuid, p_device_hash text)
returns table (match_id uuid, home_score smallint, away_score smallint, pick text, nickname text, level smallint)
language sql
stable
security definer
set search_path = public
as $$
  select p.match_id, p.home_score, p.away_score, p.pick, e.nickname, e.level
  from public.hod_prediction_entrants e
  join public.hod_predictions p on p.entrant_id = e.id
  join public.hod_matches m on m.id = p.match_id
  join public.hod_sports s on s.id = m.sport_id
  where e.edition_id = p_edition
    and e.device_hash = p_device_hash
    and s.edition_id = p_edition
    and not e.hidden
    and coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false)
$$;

revoke execute on function public.hod_my_predictions(uuid, text) from public;
grant execute on function public.hod_my_predictions(uuid, text) to anon, authenticated;

alter table public.hod_predictions
  drop column if exists red_card_pick,
  drop column if exists first_scorer_id;

alter table public.hod_matches drop column if exists prediction_extras;
