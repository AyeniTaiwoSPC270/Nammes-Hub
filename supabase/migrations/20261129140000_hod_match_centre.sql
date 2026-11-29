-- HOD Games match centre: a running clock, a match event log, and the per-sport period rules both need.
--
-- The clock is stored as a pause-safe split, never as "seconds elapsed". A phone that sleeps at the venue, a
-- browser tab that is reopened an hour later and a page polled every 15 seconds all have to read the same
-- number, so the truth is `clock_offset_seconds` (period time banked before the current run) plus the time
-- since `clock_started_at` while `clock_running`. A ticker written by a browser would be a second clock and
-- the two would disagree the moment one tab was throttled.
--
-- The period length belongs to the sport, not the match: football is 2 x 45, basketball 4 x 10, and a
-- volleyball match or a chess board has no clock at all. `clock_periods = 0` is that fourth case, and the
-- pair check keeps a row from claiming a period count with no length.

alter table public.hod_sports
  add column clock_periods smallint not null default 0
    check (clock_periods between 0 and 6),
  add column clock_minutes smallint not null default 0
    check (clock_minutes between 0 and 120),
  add constraint hod_sports_clock_pair
    check ((clock_periods = 0 and clock_minutes = 0) or (clock_periods > 0 and clock_minutes > 0));

-- `clock_period` is capped at 6 like the sport's own count, and never rolled past the last period by the
-- desk: extra time is a longer last period (`clock_added_minutes`), not a seventh one, because a seventh
-- period would make `periodLabel` invent a name no sport uses.
alter table public.hod_matches
  add column clock_period smallint not null default 1
    check (clock_period between 1 and 6),
  add column clock_offset_seconds integer not null default 0
    check (clock_offset_seconds >= 0),
  add column clock_started_at timestamptz,
  add column clock_running boolean not null default false,
  add column clock_added_minutes smallint not null default 0
    check (clock_added_minutes between 0 and 30),
  add constraint hod_matches_clock_started
    check (not clock_running or clock_started_at is not null);

create table public.hod_match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  team_id uuid references public.hod_teams (id) on delete set null,
  player_id uuid references public.hod_players (id) on delete set null,
  kind text not null
    check (kind in ('goal', 'own_goal', 'penalty', 'yellow', 'red', 'point', 'set', 'note')),
  minute smallint check (minute is null or minute between 0 and 200),
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now()
);

-- The timeline reads one match in minute order; the goals list on a sports page would read many, hence the
-- match id first rather than a bare `created_at` index.
create index hod_match_events_match_idx on public.hod_match_events (match_id, minute);

alter table public.hod_match_events enable row level security;

create policy hod_match_events_public_select on public.hod_match_events for select using (true);
create policy hod_match_events_admin_insert on public.hod_match_events for insert with check ((select public.is_admin()));
create policy hod_match_events_admin_update on public.hod_match_events for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_match_events_admin_delete on public.hod_match_events for delete using ((select public.is_admin()));

revoke all on public.hod_match_events from anon, authenticated;
grant select on public.hod_match_events to anon;
grant select, insert, update, delete on public.hod_match_events to authenticated;

create policy mfa_required_insert on public.hod_match_events as restrictive
  for insert with check ((select public.admin_mfa_ok()));
create policy mfa_required_update on public.hod_match_events as restrictive
  for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()));
create policy mfa_required_delete on public.hod_match_events as restrictive
  for delete using ((select public.admin_mfa_ok()));

-- One row per goal at a live venue is noise; deleting a whole match's log is the record worth keeping.
create trigger hod_match_events_audit_del after delete on public.hod_match_events
  for each row execute function public.log_change();
