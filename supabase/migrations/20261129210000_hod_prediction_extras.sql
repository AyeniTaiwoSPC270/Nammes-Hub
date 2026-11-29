-- HOD Games: a first-scorer and red-card pick alongside the scoreline.
--
-- The prediction league only ever asked for the result, which makes every card the same card. A football
-- fixture can ask two more questions cheaply, because the answers are already recorded as match events:
-- the first `goal` names the scorer, any `red` answers the card question.
--
-- Both are per match, not per sport (`hod_matches.prediction_extras`): the same sport's early rounds may
-- ask only for the score, and a chess board would have nothing to ask. An unanswered extra is null and
-- scores nothing; it never makes a row invalid, which is why the existing `hod_predictions_shape` check is
-- untouched.

alter table public.hod_matches
  add column prediction_extras boolean not null default false;

comment on column public.hod_matches.prediction_extras is
  'When true the prediction card also asks for the first scorer and whether a red card is shown.';

alter table public.hod_predictions
  add column first_scorer_id uuid references public.hod_players (id) on delete set null,
  add column red_card_pick boolean;

comment on column public.hod_predictions.first_scorer_id is
  'The player the entrant picked to score first. Null means they did not answer.';
comment on column public.hod_predictions.red_card_pick is
  'True = a red card will be shown, false = it will not, null = not answered.';

-- ---------- Scoring ----------
-- `hod_prediction_points` is unchanged: the bonus is a separate fact about the same row, and folding it
-- into a function whose signature is (kind, pick, scores…) would mean passing the events' answers through
-- a grading function that has no business reading them. The bonus lives in the two leaderboards, which are
-- the only readers of points.
--
-- The definition is replaced rather than extended because `create or replace` on a SQL function is the only
-- way to change its body, and both boards must agree.

create or replace function public.hod_leaderboard(p_edition uuid)
returns table (nickname text, level smallint, points int, exacts int, played int, "position" int)
language sql
stable
security definer
set search_path = public
as $$
  with first_goals as (
    -- The first goal of the match, by minute, with the event order breaking a tie at the same minute.
    select distinct on (match_id) match_id, player_id
    from public.hod_match_events
    where kind = 'goal' and player_id is not null
    order by match_id, coalesce(minute, 200), created_at
  ),
  red_cards as (
    select distinct match_id from public.hod_match_events where kind = 'red'
  ),
  scored as (
    select
      p.entrant_id,
      public.hod_prediction_points(
        s.prediction_kind, p.pick, p.home_score, p.away_score, m.home_score, m.away_score
      ) as pts,
      -- 3 for the first scorer, 1 for the card call. Both are nothing when the entrant left them blank.
      case when p.first_scorer_id is not null and p.first_scorer_id = fg.player_id then 3 else 0 end as scorer_bonus,
      case when p.red_card_pick is not null and p.red_card_pick = (rc.match_id is not null) then 1 else 0 end as card_bonus
    from public.hod_predictions p
    join public.hod_matches m on m.id = p.match_id
    join public.hod_sports s on s.id = m.sport_id
    left join first_goals fg on fg.match_id = p.match_id
    left join red_cards rc on rc.match_id = p.match_id
    where s.edition_id = p_edition and m.status = 'final'
  ),
  totals as (
    select
      e.id,
      e.nickname,
      e.level,
      e.created_at,
      coalesce(sum(coalesce(scored.pts, 0) + scored.scorer_bonus + scored.card_bonus), 0)::int as points,
      -- Full marks by the base rule only: a bonus must not turn a 1-point right result into an "exact".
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
  with first_goals as (
    select distinct on (match_id) match_id, player_id
    from public.hod_match_events
    where kind = 'goal' and player_id is not null
    order by match_id, coalesce(minute, 200), created_at
  ),
  red_cards as (
    select distinct match_id from public.hod_match_events where kind = 'red'
  ),
  scored as (
    select
      p.entrant_id,
      public.hod_prediction_points(
        s.prediction_kind, p.pick, p.home_score, p.away_score, m.home_score, m.away_score
      ) as pts,
      case when p.first_scorer_id is not null and p.first_scorer_id = fg.player_id then 3 else 0 end as scorer_bonus,
      case when p.red_card_pick is not null and p.red_card_pick = (rc.match_id is not null) then 1 else 0 end as card_bonus
    from public.hod_predictions p
    join public.hod_matches m on m.id = p.match_id
    join public.hod_sports s on s.id = m.sport_id
    left join first_goals fg on fg.match_id = p.match_id
    left join red_cards rc on rc.match_id = p.match_id
    where s.edition_id = p_edition and m.status = 'final'
  ),
  totals as (
    select
      e.id, e.nickname, e.level, e.device_hash, e.created_at,
      coalesce(sum(coalesce(scored.pts, 0) + scored.scorer_bonus + scored.card_bonus), 0)::int as points,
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

-- A return type that gains columns cannot be replaced in place, and a dropped function loses its grants,
-- so the drop and the re-grant are both required — the same note 20261129150000 makes.
drop function if exists public.hod_my_predictions(uuid, text);

create or replace function public.hod_my_predictions(p_edition uuid, p_device_hash text)
returns table (
  match_id uuid,
  home_score smallint,
  away_score smallint,
  pick text,
  first_scorer_id uuid,
  red_card_pick boolean,
  nickname text,
  level smallint
)
language sql
stable
security definer
set search_path = public
as $$
  select p.match_id, p.home_score, p.away_score, p.pick, p.first_scorer_id, p.red_card_pick, e.nickname, e.level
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
