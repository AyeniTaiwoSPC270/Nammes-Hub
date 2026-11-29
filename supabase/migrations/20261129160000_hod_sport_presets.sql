-- HOD Games: a sport is one of ten presets, and a match records its segments.
--
-- The docx describes football, where a result is a goals scoreline and a table is W/D/L. The edition also
-- runs chess (five boards, half points, a 3.5-1.5 team result), volleyball (sets won), basketball
-- (quarters), Call of Duty (maps in a series), scrabble, ludo, FIFA, eFootball and athletics (placings).
-- One `home_score smallint` cannot hold 3.5, and one table cannot mean sets on one page and goals on
-- another. So the sport carries a preset slug (`api/_lib/hodPresets.js` is the list and the rules), the
-- scores become fractional, and the detail behind a result lives in segments.

alter table public.hod_sports
  add column preset text not null default 'football';

-- Deliberately not a check constraint listing the ten slugs: the list belongs to `hodPresets.js`, and a
-- constraint here would mean a migration before an eleventh sport can be added. The length bound is only
-- there to stop a hand-edited row carrying a paragraph into the page.
alter table public.hod_sports
  add constraint hod_sports_preset_length check (char_length(preset) between 1 and 24);

comment on column public.hod_sports.preset is
  'Which sport shape this sport uses: football, basketball, volleyball, chess, scrabble, ludo, fifa, efootball, cod or athletics. See api/_lib/hodPresets.js.';

update public.hod_sports set preset = case slug
  when 'basketball' then 'basketball'
  when 'volleyball' then 'volleyball'
  when 'chess' then 'chess'
  when 'scrabble' then 'scrabble'
  when 'ludo' then 'ludo'
  when 'fifa' then 'fifa'
  when 'efootball' then 'efootball'
  when 'e-football' then 'efootball'
  when 'cod' then 'cod'
  when 'call-of-duty' then 'cod'
  when 'athletics' then 'athletics'
  else 'football'
end;

-- Chess board points are halves, so the columns cannot stay `smallint`. numeric(6,1) keeps every existing
-- value, prints 3.5 as 3.5, and the existing `>= 0` checks still apply after the type change.
alter table public.hod_matches
  alter column home_score type numeric(6, 1),
  alter column away_score type numeric(6, 1);

-- ---------- Segments ----------
-- One row per half, quarter, set, board, map, leg or scrabble/ludo game. The table is deliberately
-- sport-agnostic: `segment_no` is the board number, and the sport's preset says what it means. A segment
-- with a null score is a placeholder the desk created and has not filled in, not a 0-0.
create table public.hod_match_segments (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  segment_no smallint not null check (segment_no between 1 and 9),
  home numeric(6, 1) check (home is null or home >= 0),
  away numeric(6, 1) check (away is null or away >= 0),
  note text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, segment_no)
);

create index hod_match_segments_match_idx on public.hod_match_segments (match_id, segment_no);

-- ---------- Player stat sheet ----------
-- Per-player, per-match statistics. `segment_no` is null for a whole-match line (football's goals and
-- key passes) and set for a per-board or per-game line (chess board 3, scrabble game 1). The stats are
-- jsonb because a basketball player and a Chess player share no fields; the preset's `stats` list is the
-- vocabulary the desk and the match centre read, and the handler validates keys before writing.
create table public.hod_match_player_stats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  player_id uuid not null references public.hod_players (id) on delete cascade,
  segment_no smallint check (segment_no is null or segment_no between 1 and 9),
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hod_match_player_stats_match_idx on public.hod_match_player_stats (match_id);

-- Two partial indexes rather than one unique constraint: a unique constraint treats nulls as distinct,
-- so it would happily store three whole-match rows for the same player in the same match.
create unique index hod_match_player_stats_whole_key
  on public.hod_match_player_stats (match_id, player_id)
  where segment_no is null;
create unique index hod_match_player_stats_segment_key
  on public.hod_match_player_stats (match_id, player_id, segment_no)
  where segment_no is not null;

-- ---------- updated_at ----------
create trigger hod_match_segments_touch before update on public.hod_match_segments
  for each row execute function public.touch_hod_updated_at();
create trigger hod_match_player_stats_touch before update on public.hod_match_player_stats
  for each row execute function public.touch_hod_updated_at();

-- ---------- Row level security ----------
-- Public read, admin write, same as the rest of the HOD tables: a segment queued for review is a
-- scoreboard missing a quarter during a live game.
alter table public.hod_match_segments enable row level security;
alter table public.hod_match_player_stats enable row level security;

create policy hod_match_segments_public_select on public.hod_match_segments for select using (true);
create policy hod_match_segments_admin_insert on public.hod_match_segments for insert with check ((select public.is_admin()));
create policy hod_match_segments_admin_update on public.hod_match_segments for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_match_segments_admin_delete on public.hod_match_segments for delete using ((select public.is_admin()));

create policy hod_match_player_stats_public_select on public.hod_match_player_stats for select using (true);
create policy hod_match_player_stats_admin_insert on public.hod_match_player_stats for insert with check ((select public.is_admin()));
create policy hod_match_player_stats_admin_update on public.hod_match_player_stats for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_match_player_stats_admin_delete on public.hod_match_player_stats for delete using ((select public.is_admin()));

revoke all on public.hod_match_segments, public.hod_match_player_stats from anon, authenticated;
grant select on public.hod_match_segments, public.hod_match_player_stats to anon;
grant select, insert, update, delete on public.hod_match_segments, public.hod_match_player_stats to authenticated;

-- ---------- Two-factor enforcement ----------
-- Additive and restrictive, same as the HOD tables in 20261129120000_hod_games.sql. Restrictive policies
-- must pass in addition to the normal ones, so no existing rule is touched.
do $$
declare t text;
begin
  foreach t in array array['hod_match_segments', 'hod_match_player_stats'] loop
    execute format('create policy mfa_required_insert on public.%I as restrictive for insert with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_update on public.%I as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_delete on public.%I as restrictive for delete using ((select public.admin_mfa_ok()))', t);
  end loop;
end $$;

-- ---------- Audit ----------
create trigger hod_match_segments_audit_del after delete on public.hod_match_segments
  for each row execute function public.log_change();
create trigger hod_match_player_stats_audit_del after delete on public.hod_match_player_stats
  for each row execute function public.log_change();
