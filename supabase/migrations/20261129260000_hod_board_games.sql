-- HOD Games: a four-level board.
--
-- Ludo and scrabble were modelled as two levels with reps (`hod_match_segments.seats`), which covers the
-- department's usual two-sided board but not the real thing: four levels at one table, one player each, and a
-- finishing order from 1st to 4th. A two-sided `hod_matches` row cannot hold that, and reusing `home`/`away`
-- for two of the four would be a lie the standings then repeat.
--
-- So it is its own pair of tables, and a sport opts in with `board_games`. A board sport derives its
-- placements from these games, which is what feeds the overall cup — the levels still score through the same
-- placement points as every other sport, so the overall table needs no special case.
--
-- `hod_match_segments.seats` stays for the two-level form. This table is the four-level form, not a
-- replacement: a scrabble sport with two reps a side is still a match.

alter table public.hod_sports
  add column board_games boolean not null default false;

comment on column public.hod_sports.board_games is
  'When true the sport is played as four-level boards: results live in hod_board_games, not in fixtures.';

create table public.hod_board_games (
  id uuid primary key default gen_random_uuid(),
  sport_id uuid not null references public.hod_sports (id) on delete cascade,
  played_at timestamptz,
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now()
);

create index hod_board_games_sport_idx on public.hod_board_games (sport_id, played_at);

create table public.hod_board_seats (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.hod_board_games (id) on delete cascade,
  team_id uuid not null references public.hod_teams (id) on delete cascade,
  player_id uuid references public.hod_players (id) on delete set null,
  place smallint check (place is null or place between 1 and 4),
  score numeric(6, 1) check (score is null or score >= 0),
  -- One seat per level, and one level per finishing place. Partial indexes because a null place (a scrabble
  -- seat, where only the score is recorded) must not collide with another null.
  unique (game_id, team_id)
);

create unique index hod_board_seats_place_key on public.hod_board_seats (game_id, place)
  where place is not null;

create index hod_board_seats_game_idx on public.hod_board_seats (game_id);
create index hod_board_seats_team_idx on public.hod_board_seats (team_id);

alter table public.hod_board_games enable row level security;
alter table public.hod_board_seats enable row level security;

create policy hod_board_games_public_select on public.hod_board_games for select using (true);
create policy hod_board_seats_public_select on public.hod_board_seats for select using (true);

create policy hod_board_games_admin_insert on public.hod_board_games for insert with check ((select public.is_admin()));
create policy hod_board_games_admin_update on public.hod_board_games for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_board_games_admin_delete on public.hod_board_games for delete using ((select public.is_admin()));

create policy hod_board_seats_admin_insert on public.hod_board_seats for insert with check ((select public.is_admin()));
create policy hod_board_seats_admin_update on public.hod_board_seats for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_board_seats_admin_delete on public.hod_board_seats for delete using ((select public.is_admin()));

revoke all on public.hod_board_games, public.hod_board_seats from anon, authenticated;

grant select on public.hod_board_games, public.hod_board_seats to anon;
grant select, insert, update, delete on public.hod_board_games, public.hod_board_seats to authenticated;

do $$
declare t text;
begin
  foreach t in array array['hod_board_games', 'hod_board_seats'] loop
    execute format('create policy mfa_required_insert on public.%I as restrictive for insert with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_update on public.%I as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_delete on public.%I as restrictive for delete using ((select public.admin_mfa_ok()))', t);
  end loop;
end $$;

-- A deleted game is a deleted result, and the audit row is the record. Seats go with it and are not audited
-- separately: one row per seat at a live table is noise.
create trigger hod_board_games_audit_del after delete on public.hod_board_games
  for each row execute function public.log_change();
