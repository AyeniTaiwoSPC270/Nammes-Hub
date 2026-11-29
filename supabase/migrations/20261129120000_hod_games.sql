-- HOD Games: the department's inter-level sports competition.
--
-- Seven tables, one edition at a time. An edition holds sports; a sport holds one team per level; a team
-- holds its squad; a sport holds its fixtures. Placements are stored only for `placing` sports (athletics,
-- novelty events) because a placement has no opponent, score or kick-off. Everything else is derived from
-- matches by `api/_lib/hodFormat.js`.
--
-- Dates are `date`, kick-offs are `timestamptz`. An edition runs across calendar days, and
-- `new Date('2026-11-30')` is UTC midnight -- reading back as the 29th west of Greenwich. A match, by
-- contrast, really happens at an instant, so `starts_at` is a timestamp and every screen renders it in
-- Africa/Lagos rather than the viewer's timezone.

create table public.hod_editions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  tagline text,
  starts_on date,
  ends_on date,
  is_current boolean not null default false,
  placement_points jsonb not null default '{"1":5,"2":3,"3":1}'::jsonb
    check (jsonb_typeof(placement_points) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hod_editions_range_ordered
    check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

-- Exactly one current edition. A partial unique index rather than a boolean check, so making a new
-- edition current has to clear the old one first and cannot leave two rows claiming the public page.
create unique index hod_editions_one_current on public.hod_editions (is_current)
  where is_current;

create table public.hod_sports (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.hod_editions (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  icon text not null default 'trophy',
  sort smallint not null default 0,
  format jsonb not null default '{"kind":"group_knockout","qualifiers":4,"third_place":true}'::jsonb
    check (jsonb_typeof(format) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (edition_id, slug)
);

create index hod_sports_edition_idx on public.hod_sports (edition_id, sort);

create table public.hod_teams (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.hod_sports (id) on delete cascade,
  level smallint not null check (level in (100, 200, 300, 400, 500)),
  name text,
  -- 'knockout' is how a level "already qualified": it skips the group and takes a seeded bracket slot.
  entry text not null default 'group' check (entry in ('group', 'knockout')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sport_id, level)
);

create index hod_teams_sport_idx on public.hod_teams (sport_id);

create table public.hod_players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.hod_teams (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  jersey_no smallint check (jersey_no is null or jersey_no between 1 and 99),
  role text check (role is null or char_length(role) <= 40),
  is_captain boolean not null default false,
  created_at timestamptz not null default now()
);

create index hod_players_team_idx on public.hod_players (team_id);

create table public.hod_matches (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.hod_sports (id) on delete cascade,
  stage text not null check (stage in ('group', 'quarter', 'semi', 'final', 'third')),
  slot smallint not null,
  home_team_id uuid references public.hod_teams (id) on delete set null,
  away_team_id uuid references public.hod_teams (id) on delete set null,
  starts_at timestamptz,
  venue text check (venue is null or char_length(venue) <= 80),
  home_score smallint check (home_score is null or home_score >= 0),
  away_score smallint check (away_score is null or away_score >= 0),
  home_pens smallint check (home_pens is null or home_pens >= 0),
  away_pens smallint check (away_pens is null or away_pens >= 0),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'final')),
  note text check (note is null or char_length(note) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (sport_id, stage, slot),
  -- A final without both scores would advance the bracket off a match nobody played.
  constraint hod_matches_final_has_score
    check (status <> 'final' or (home_score is not null and away_score is not null)),
  -- A shootout never ends level, so a level tie with equal penalties is not a settled tie.
  constraint hod_matches_pens_decided
    check (home_pens is null or away_pens is null or home_pens <> away_pens)
);

create index hod_matches_sport_idx on public.hod_matches (sport_id, starts_at);

create table public.hod_placements (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.hod_sports (id) on delete cascade,
  team_id uuid not null references public.hod_teams (id) on delete cascade,
  place smallint not null check (place between 1 and 5),
  created_at timestamptz not null default now(),
  unique (sport_id, team_id),
  unique (sport_id, place)
);

create table public.hod_sponsors (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.hod_editions (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  logo_url text,
  link_url text,
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);

create index hod_sponsors_edition_idx on public.hod_sponsors (edition_id, sort);

-- ---------- updated_at ----------
-- The admin screens write whole rows through supabase-js, so nothing would remember to bump the
-- timestamp; the calendar's touch_calendar_updated_at is the same pattern for the same reason.
create or replace function public.touch_hod_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger hod_editions_touch before update on public.hod_editions
  for each row execute function public.touch_hod_updated_at();
create trigger hod_sports_touch before update on public.hod_sports
  for each row execute function public.touch_hod_updated_at();
create trigger hod_teams_touch before update on public.hod_teams
  for each row execute function public.touch_hod_updated_at();

-- A match carries who saved it, and the desk's compare-and-swap reads `updated_at` back. Both are set
-- here rather than by the client: a client-supplied `updated_by` is a claim, and a client-supplied
-- `updated_at` would let a save pass its own compare-and-swap.
create or replace function public.touch_hod_match()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger hod_matches_touch before insert or update on public.hod_matches
  for each row execute function public.touch_hod_match();

-- ---------- Row level security ----------
-- Public-select, admin-write. This is the one place the repo's review queue is deliberately bypassed:
-- a score queued for owner approval is a score missing from the page during a live match. The review
-- queue covers content; a match result is a record.
alter table public.hod_editions enable row level security;
alter table public.hod_sports enable row level security;
alter table public.hod_teams enable row level security;
alter table public.hod_players enable row level security;
alter table public.hod_matches enable row level security;
alter table public.hod_placements enable row level security;
alter table public.hod_sponsors enable row level security;

create policy hod_editions_public_select on public.hod_editions for select using (true);
create policy hod_sports_public_select on public.hod_sports for select using (true);
create policy hod_teams_public_select on public.hod_teams for select using (true);
create policy hod_players_public_select on public.hod_players for select using (true);
create policy hod_matches_public_select on public.hod_matches for select using (true);
create policy hod_placements_public_select on public.hod_placements for select using (true);
create policy hod_sponsors_public_select on public.hod_sponsors for select using (true);

create policy hod_editions_admin_insert on public.hod_editions for insert with check ((select public.is_admin()));
create policy hod_editions_admin_update on public.hod_editions for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_editions_admin_delete on public.hod_editions for delete using ((select public.is_admin()));

create policy hod_sports_admin_insert on public.hod_sports for insert with check ((select public.is_admin()));
create policy hod_sports_admin_update on public.hod_sports for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_sports_admin_delete on public.hod_sports for delete using ((select public.is_admin()));

create policy hod_teams_admin_insert on public.hod_teams for insert with check ((select public.is_admin()));
create policy hod_teams_admin_update on public.hod_teams for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_teams_admin_delete on public.hod_teams for delete using ((select public.is_admin()));

create policy hod_players_admin_insert on public.hod_players for insert with check ((select public.is_admin()));
create policy hod_players_admin_update on public.hod_players for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_players_admin_delete on public.hod_players for delete using ((select public.is_admin()));

create policy hod_matches_admin_insert on public.hod_matches for insert with check ((select public.is_admin()));
create policy hod_matches_admin_update on public.hod_matches for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_matches_admin_delete on public.hod_matches for delete using ((select public.is_admin()));

create policy hod_placements_admin_insert on public.hod_placements for insert with check ((select public.is_admin()));
create policy hod_placements_admin_update on public.hod_placements for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_placements_admin_delete on public.hod_placements for delete using ((select public.is_admin()));

create policy hod_sponsors_admin_insert on public.hod_sponsors for insert with check ((select public.is_admin()));
create policy hod_sponsors_admin_update on public.hod_sponsors for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_sponsors_admin_delete on public.hod_sponsors for delete using ((select public.is_admin()));

-- ---------- Grants ----------
-- Both roles are revoked, not just anon: `alter default privileges` only covers anon, so a table created
-- afterwards still inherits the platform default `grant all` for authenticated -- TRUNCATE included, and
-- TRUNCATE is not subject to RLS. Every table added since 20260929071000_least_privilege_grants.sql
-- repeats this.
revoke all on
  public.hod_editions, public.hod_sports, public.hod_teams, public.hod_players,
  public.hod_matches, public.hod_placements, public.hod_sponsors
from anon, authenticated;

grant select on
  public.hod_editions, public.hod_sports, public.hod_teams, public.hod_players,
  public.hod_matches, public.hod_placements, public.hod_sponsors
to anon;

grant select, insert, update, delete on
  public.hod_editions, public.hod_sports, public.hod_teams, public.hod_players,
  public.hod_matches, public.hod_placements, public.hod_sponsors
to authenticated;

-- ---------- Two-factor enforcement ----------
-- Additive and restrictive, exactly as 20260929150000_admin_mfa_enforcement.sql does it. Restrictive
-- policies must pass IN ADDITION to the normal ones, so no existing rule is touched.
do $$
declare t text;
begin
  foreach t in array array['hod_editions', 'hod_sports', 'hod_teams', 'hod_players',
                           'hod_matches', 'hod_placements', 'hod_sponsors'] loop
    execute format('create policy mfa_required_insert on public.%I as restrictive for insert with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_update on public.%I as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_delete on public.%I as restrictive for delete using ((select public.admin_mfa_ok()))', t);
  end loop;
end $$;

-- ---------- Audit ----------
-- Score updates are not logged: the row already carries `updated_by` and `updated_at`, and one audit row
-- per save at a live venue is noise, not a record. Deleting a sport or an edition takes its fixtures and
-- squads with it, so those deletes are.
create trigger hod_editions_audit_del after delete on public.hod_editions
  for each row execute function public.log_change();
create trigger hod_sports_audit_del after delete on public.hod_sports
  for each row execute function public.log_change();
create trigger hod_teams_audit_del after delete on public.hod_teams
  for each row execute function public.log_change();
create trigger hod_matches_audit_del after delete on public.hod_matches
  for each row execute function public.log_change();
create trigger hod_sponsors_audit_del after delete on public.hod_sponsors
  for each row execute function public.log_change();

-- ---------- Kill switch ----------
-- Off by default: the venue is live before the page is ready, and an empty public page is worse than a
-- hidden one. The owner flips it in System once the edition is entered.
insert into public.feature_flags (key, enabled) values ('hod_games', false)
on conflict (key) do nothing;
