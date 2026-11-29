-- HOD Games fan engagement: Player of the Match voting, score predictions, and a photo folder link.
--
-- The audience has no account — the link is dropped in a WhatsApp group — so the identity is a device
-- token hashed to 64 hex characters. Only the hash is stored; a cleared browser is a new voter, which
-- is accepted rather than defended against, because the alternative (an IP rule) blocks a whole
-- hostel or venue to stop one person.
--
-- Writes never come from the browser directly. `api/submit-public.js` verifies Turnstile and inserts
-- with the service role, so the three identity tables below grant nothing to `anon`. Reads leave as
-- aggregates through security-definer functions; a nomination shortlist is the only thing public.

create table public.hod_potm_ballots (
  match_id uuid primary key references public.hod_matches (id) on delete cascade,
  closes_at timestamptz not null default (now() + interval '24 hours'),
  revealed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.hod_potm_nominees (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_potm_ballots (match_id) on delete cascade,
  player_id uuid references public.hod_players (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);

create index hod_potm_nominees_match_idx on public.hod_potm_nominees (match_id, sort);

create table public.hod_potm_votes (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_potm_ballots (match_id) on delete cascade,
  nominee_id uuid references public.hod_potm_nominees (id) on delete cascade,
  write_in_name text check (write_in_name is null or char_length(write_in_name) between 2 and 40),
  device_hash text not null check (device_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique (match_id, device_hash),
  -- Exactly one choice, never both and never neither.
  constraint hod_potm_votes_one_choice check ((nominee_id is null) <> (write_in_name is null))
);

create index hod_potm_votes_match_idx on public.hod_potm_votes (match_id);

create table public.hod_prediction_entrants (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.hod_editions (id) on delete cascade,
  device_hash text not null check (device_hash ~ '^[a-f0-9]{64}$'),
  nickname text not null check (char_length(nickname) between 2 and 20),
  level smallint not null check (level in (100, 200, 300, 400, 500)),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (edition_id, device_hash)
);

create table public.hod_predictions (
  id uuid primary key default gen_random_uuid(),
  entrant_id uuid not null references public.hod_prediction_entrants (id) on delete cascade,
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  home_score smallint not null check (home_score between 0 and 99),
  away_score smallint not null check (away_score between 0 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entrant_id, match_id)
);

create index hod_predictions_match_idx on public.hod_predictions (match_id);

-- The album link for a fixture. https only, the same rule every other image URL in the schema follows.
alter table public.hod_matches
  add column photo_url text check (photo_url is null or photo_url ~ '^https://');

create trigger hod_predictions_touch before update on public.hod_predictions
  for each row execute function public.touch_hod_updated_at();

-- ---------- Row level security ----------
-- Ballots and nominees are read by the vote page before anyone has voted; neither carries an identity.
-- The three identity tables keep every row to admins and the service role.
alter table public.hod_potm_ballots enable row level security;
alter table public.hod_potm_nominees enable row level security;
alter table public.hod_potm_votes enable row level security;
alter table public.hod_prediction_entrants enable row level security;
alter table public.hod_predictions enable row level security;

create policy hod_potm_ballots_public_select on public.hod_potm_ballots for select using (true);
create policy hod_potm_nominees_public_select on public.hod_potm_nominees for select using (true);

create policy hod_potm_ballots_admin_insert on public.hod_potm_ballots for insert with check ((select public.is_admin()));
create policy hod_potm_ballots_admin_update on public.hod_potm_ballots for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_potm_ballots_admin_delete on public.hod_potm_ballots for delete using ((select public.is_admin()));

create policy hod_potm_nominees_admin_insert on public.hod_potm_nominees for insert with check ((select public.is_admin()));
create policy hod_potm_nominees_admin_update on public.hod_potm_nominees for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_potm_nominees_admin_delete on public.hod_potm_nominees for delete using ((select public.is_admin()));

create policy hod_potm_votes_admin_select on public.hod_potm_votes for select using ((select public.is_admin()));
create policy hod_potm_votes_admin_update on public.hod_potm_votes for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_potm_votes_admin_delete on public.hod_potm_votes for delete using ((select public.is_admin()));

create policy hod_prediction_entrants_admin_select on public.hod_prediction_entrants for select using ((select public.is_admin()));
create policy hod_prediction_entrants_admin_update on public.hod_prediction_entrants for update using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- Grants ----------
revoke all on
  public.hod_potm_ballots, public.hod_potm_nominees, public.hod_potm_votes,
  public.hod_prediction_entrants, public.hod_predictions
from anon, authenticated;

-- The vote page shows the shortlist before the ballot is revealed.
grant select on public.hod_potm_ballots, public.hod_potm_nominees to anon;

grant select, insert, update, delete on public.hod_potm_ballots, public.hod_potm_nominees to authenticated;
grant select, update, delete on public.hod_potm_votes to authenticated;
grant select, update on public.hod_prediction_entrants to authenticated;

-- ---------- Two-factor enforcement ----------
do $$
declare t text;
begin
  foreach t in array array['hod_potm_ballots', 'hod_potm_nominees', 'hod_potm_votes',
                           'hod_prediction_entrants', 'hod_predictions'] loop
    execute format('create policy mfa_required_insert on public.%I as restrictive for insert with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_update on public.%I as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_delete on public.%I as restrictive for delete using ((select public.admin_mfa_ok()))', t);
  end loop;
end $$;

-- ---------- Audit ----------
-- A deleted ballot takes votes with it; the deletion is the record. Votes and predictions are not
-- audited individually -- one row per tap at a live match is noise, not a trail.
create trigger hod_potm_ballots_audit_del after delete on public.hod_potm_ballots
  for each row execute function public.log_change();
create trigger hod_potm_nominees_audit_del after delete on public.hod_potm_nominees
  for each row execute function public.log_change();

-- ---------- Scoring ----------
-- One implementation, in SQL, because the leaderboard is the only place points are read. A JS copy
-- would have no caller and the two would eventually disagree about the result sign.
create or replace function public.hod_prediction_points(
  pred_home smallint,
  pred_away smallint,
  actual_home smallint,
  actual_away smallint
)
returns int
language sql
immutable
as $$
  select case
    when pred_home = actual_home and pred_away = actual_away then 5
    when sign(pred_home::numeric - pred_away) = sign(actual_home::numeric - actual_away) then 2
    else 0
  end
$$;

-- ---------- Reads ----------
-- Counts only, and only after the reveal: a live tally steers the vote. Write-ins are omitted; a
-- promoted write-in has become a nominee, which is what makes it public.
create or replace function public.hod_potm_tally(p_match uuid)
returns table (nominee_id uuid, display_name text, votes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.display_name, count(v.id)::bigint
  from public.hod_potm_nominees n
  join public.hod_potm_ballots b on b.match_id = n.match_id
  left join public.hod_potm_votes v on v.nominee_id = n.id
  where n.match_id = p_match
    and b.revealed_at is not null
    and coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false)
  group by n.id, n.display_name, n.sort
  order by count(v.id) desc, n.sort, n.display_name
$$;

-- The winning name per revealed match, for the fixture rows. A tie falls to the nominee the admin
-- listed first, which is a visible rule rather than an arbitrary one.
create or replace function public.hod_potm_winners(p_edition uuid)
returns table (match_id uuid, display_name text, votes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (n.match_id)
    n.match_id, n.display_name, count(v.id)::bigint as votes
  from public.hod_potm_nominees n
  join public.hod_potm_ballots b on b.match_id = n.match_id
  join public.hod_matches m on m.id = n.match_id
  join public.hod_sports s on s.id = m.sport_id
  left join public.hod_potm_votes v on v.nominee_id = n.id
  where s.edition_id = p_edition
    and b.revealed_at is not null
    and coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false)
  group by n.match_id, n.id, n.display_name, n.sort
  order by n.match_id, count(v.id) desc, n.sort, n.display_name
$$;

-- `position` is quoted throughout: it is a keyword, so Postgres reads a bare one in a column
-- definition as the POSITION(...) function and the whole migration fails to parse. The name itself is
-- kept because the leaderboard pages read `row.position` off the returned JSON.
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
      public.hod_prediction_points(p.home_score, p.away_score, m.home_score, m.away_score) as pts,
      (p.home_score = m.home_score and p.away_score = m.away_score) as exact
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
      count(*) filter (where scored.exact)::int as exacts,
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

-- The reader's own row, so a page can append it when they sit outside the visible top 50. Kept
-- separate from hod_leaderboard because that function's shape is the public board; the device hash
-- is the only way to name "me" without an account.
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
      public.hod_prediction_points(p.home_score, p.away_score, m.home_score, m.away_score) as pts,
      (p.home_score = m.home_score and p.away_score = m.away_score) as exact
    from public.hod_predictions p
    join public.hod_matches m on m.id = p.match_id
    join public.hod_sports s on s.id = m.sport_id
    where s.edition_id = p_edition and m.status = 'final'
  ),
  totals as (
    select
      e.id, e.nickname, e.level, e.device_hash, e.created_at,
      coalesce(sum(scored.pts), 0)::int as points,
      count(*) filter (where scored.exact)::int as exacts,
      count(scored.entrant_id)::int as played
    from public.hod_prediction_entrants e
    left join scored on scored.entrant_id = e.id
    where e.edition_id = p_edition
      and not e.hidden
      -- The admin Fans tab reads this board; hiding it from the organiser when the public switch is
      -- off would make the tab look broken. Every other reader still needs the switch.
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

-- A device reads back its own picks to prefill the card. The hash is the bearer secret; no id or
-- nickname of another entrant is reachable from it.
create or replace function public.hod_my_predictions(p_edition uuid, p_device_hash text)
returns table (match_id uuid, home_score smallint, away_score smallint, nickname text, level smallint)
language sql
stable
security definer
set search_path = public
as $$
  select p.match_id, p.home_score, p.away_score, e.nickname, e.level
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

-- Turn a write-in into a nominee and move its votes, so the promoted name joins the public tally.
create or replace function public.hod_potm_promote(p_match uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nominee uuid;
  -- The same fold the browser uses to group write-ins: case, spacing and punctuation out.
  v_norm text := regexp_replace(
    regexp_replace(lower(btrim(coalesce(p_name, ''))), '[^[:alnum:] ]+', '', 'g'),
    '\s+', ' ', 'g'
  );
begin
  if not public.is_admin() then
    return null;
  end if;
  if v_norm = '' then
    return null;
  end if;

  select id into v_nominee
  from public.hod_potm_nominees
  where match_id = p_match
    and regexp_replace(
      regexp_replace(lower(btrim(display_name)), '[^[:alnum:] ]+', '', 'g'),
      '\s+', ' ', 'g'
    ) = v_norm
  limit 1;

  if v_nominee is null then
    insert into public.hod_potm_nominees (match_id, display_name, sort)
    values (p_match, btrim(p_name), 100)
    returning id into v_nominee;
  end if;

  update public.hod_potm_votes
  set nominee_id = v_nominee, write_in_name = null
  where match_id = p_match
    and write_in_name is not null
    and regexp_replace(
      regexp_replace(lower(btrim(write_in_name)), '[^[:alnum:] ]+', '', 'g'),
      '\s+', ' ', 'g'
    ) = v_norm;

  return v_nominee;
end $$;

revoke execute on function
  public.hod_prediction_points(smallint, smallint, smallint, smallint),
  public.hod_potm_tally(uuid),
  public.hod_potm_winners(uuid),
  public.hod_leaderboard(uuid),
  public.hod_my_leaderboard(uuid, text),
  public.hod_my_predictions(uuid, text),
  public.hod_potm_promote(uuid, text)
from public;

-- Counts and the leaderboard are the public page's whole read surface.
grant execute on function
  public.hod_potm_tally(uuid),
  public.hod_potm_winners(uuid),
  public.hod_leaderboard(uuid),
  public.hod_my_leaderboard(uuid, text),
  public.hod_my_predictions(uuid, text)
to anon, authenticated;

-- Promotion is an admin action; the function checks is_admin() itself as well as the grant.
grant execute on function public.hod_potm_promote(uuid, text) to authenticated;

-- ---------- Kill switch ----------
-- Separate from hod_games: switching off a defaced write-in must not take the scoreboard down.
insert into public.feature_flags (key, enabled) values ('hod_fan', false)
on conflict (key) do nothing;
