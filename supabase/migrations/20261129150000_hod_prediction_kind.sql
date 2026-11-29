-- HOD Games predictions follow the sport. A football or basketball card asks for a scoreline; chess is
-- win, draw or lose; ludo and athletics only have a winner. Asking a chess player for a scoreline was the
-- whole card being wrong, so the shape is a property of the sport rather than one rule for the edition.

alter table public.hod_sports
  add column prediction_kind text not null default 'score'
    check (prediction_kind in ('score', 'outcome', 'winner'));

comment on column public.hod_sports.prediction_kind is
  'score = predict the scoreline; outcome = home, draw or away; winner = home or away, no draw.';

-- Every pick already stored is a scoreline, so the default is the correct backfill. The three slugs that
-- cannot be one are set here so a live edition does not need a manual pass on the Sports tab.
update public.hod_sports set prediction_kind = 'outcome' where slug = 'chess';
update public.hod_sports set prediction_kind = 'winner' where slug in ('ludo', 'athletics');

alter table public.hod_predictions
  alter column home_score drop not null,
  alter column away_score drop not null,
  add column pick text check (pick in ('home', 'draw', 'away'));

-- Exactly one shape per row: a scoreline or a pick, never both and never half of either. Without this a
-- row missing its away score would grade as a wrong answer instead of failing where it was written.
alter table public.hod_predictions
  add constraint hod_predictions_shape check (
    (pick is null) <> (home_score is null)
    and (home_score is null) = (away_score is null)
  );

-- ---------- Scoring ----------
-- The old four-argument form cannot grade a pick, and leaving it in place would leave a second, wrong
-- answer to the same question. It is dropped once both leaderboards below have been pointed at the new
-- signature: a SQL function's body records its dependencies, so dropping it first can be refused while
-- `hod_leaderboard` still calls it.
-- Numeric, not smallint: a chess result can be 3.5, and casting it down to 4 would grade a score
-- prediction against a scoreline nobody recorded. Picks do not read the numbers, but the signature has to
-- be able to carry them.
create or replace function public.hod_prediction_points(
  pred_kind text,
  pred_pick text,
  pred_home numeric,
  pred_away numeric,
  actual_home numeric,
  actual_away numeric
)
returns int
language sql
immutable
as $$
  select case
    when actual_home is null or actual_away is null then null
    when pred_kind = 'score' then
      case
        when pred_home is null or pred_away is null then null
        when pred_home = actual_home and pred_away = actual_away then 3
        when sign(pred_home - pred_away) = sign(actual_home - actual_away) then 1
        else 0
      end
    -- An outcome sport has no partial credit: the pick is the result or it is not. A correct pick pays the
    -- exact-score line because there is nothing closer to be right about, and a wrong one pays nothing.
    else
      case
        when pred_pick is null then null
        when pred_pick = case
          when actual_home > actual_away then 'home'
          when actual_home < actual_away then 'away'
          else 'draw'
        end then 3
        else 0
      end
  end
$$;

-- `position` is quoted throughout: it is a keyword, so Postgres reads a bare one in a column definition as
-- the POSITION(...) function and the whole migration fails to parse.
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
      -- Full marks, by the same rule the points come from: an exact scoreline, or the right pick in a
      -- sport that has no scoreline to be exact about.
      count(*) filter (where scored.pts = 3)::int as exacts,
      count(scored.entrant_id)::int as played
    from public.hod_prediction_entrants e
    left join scored on scored.entrant_id = e.id
    where e.edition_id = p_edition
      and not e.hidden
      -- The admin Fans tab reads this board; hiding it from the organiser when the public switch is
      -- off would make the tab look broken. Every other reader still needs the switch.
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

drop function if exists public.hod_prediction_points(smallint, smallint, smallint, smallint);
-- A first attempt at this migration may have installed the six-argument form with smallint actuals; leaving
-- it in place would keep an overload that silently rounds a 3.5 chess result.
drop function if exists public.hod_prediction_points(text, text, smallint, smallint, smallint, smallint);

-- A device reads back its own picks to prefill the card, so the shape it saved is the shape it gets. The
-- return type gains a column, which `create or replace` refuses; the drop is required, and the grants below
-- are re-issued because a dropped function does not come back with them.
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

revoke execute on function
  public.hod_prediction_points(text, text, numeric, numeric, numeric, numeric),
  public.hod_my_predictions(uuid, text)
from public;

grant execute on function public.hod_my_predictions(uuid, text) to anon, authenticated;
