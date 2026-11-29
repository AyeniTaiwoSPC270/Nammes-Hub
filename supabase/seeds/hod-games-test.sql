-- HOD Games test data: one edition with all seven sports, every format and every state a screen reads.
--
-- Manual, not wired into `config.toml`'s seed path: `db reset` must not fill a database with a fake
-- edition. Paste it into the SQL editor of a staging project (or `supabase db reset` + psql) after both
-- HOD migrations have been applied.
--
-- What it builds:
--   football   group_knockout, 400-level seeded straight into the semis, group stage finished
--   basketball group_knockout, one live match, bracket not yet decided
--   volleyball group_knockout, untouched (the "Not started" card state)
--   chess      league, no results
--   scrabble   league, no results
--   ludo       league, no results
--   athletics  placing, a full 1st-to-5th finishing order
--
-- It also turns both kill switches on, reveals one Player of the Match ballot, leaves a second one open,
-- seeds a prediction league with five points, two points, zero, and one hidden entrant, starts the live
-- match's clock 22 minutes ago and logs five match events for the timeline.
--
-- Everything runs in one transaction, and re-running it replaces the test edition rather than adding a
-- second one. Delete the edition (bottom of the file) to remove every row it created.

begin;

-- ---------- Kill switches ----------
-- The public pages and every read RPC are gated on these, so a seed with them off would look like a
-- broken deploy.
insert into public.feature_flags (key, enabled)
values ('hod_games', true), ('hod_fan', true)
on conflict (key) do update set enabled = excluded.enabled;

-- ---------- Edition ----------
-- One current edition is a partial unique index, so the old current has to be cleared first. This is a
-- staging-only seed: on a project with a real edition it takes the public page over.
update public.hod_editions set is_current = false where is_current;
delete from public.hod_editions where slug = 'hod-games-test';

insert into public.hod_editions
  (slug, name, tagline, starts_on, ends_on, is_current, placement_points)
values
  ('hod-games-test', 'HOD Games 2026 (test)', 'Every level, every sport.', '2026-11-30', '2026-12-05', true,
   '{"1":5,"2":3,"3":1,"4":0,"5":0}'::jsonb);

-- ---------- Sports ----------
-- Icons are from `HOD_SPORT_ICONS`: the closed list `index.html` actually loads. `strategy`, `spellcheck`,
-- `casino` and `sports_esports` are the four the ten presets added to that list.
-- `preset` is the sport's whole shape: segments, table points, stat fields and prediction card. Ten sports here,
-- not seven, so the page can be checked against every preset the organisers run.
-- The clock columns are the match timer. Football and basketball are timed with different period shapes on
-- purpose, so the desk's clock and the per-sport labels can be checked against two answers rather than one. A
-- period count of 0 is the "not timed" state volleyball and the board games use.
-- The last column is what a prediction asks for: a scoreline, a win/draw/lose pick, or a winner with no draw.
insert into public.hod_sports
  (edition_id, name, slug, preset, icon, sort, format, clock_periods, clock_minutes, prediction_kind)
select
  e.id, v.name, v.slug, v.preset, v.icon, v.sort, v.format::jsonb,
  v.clock_periods, v.clock_minutes, v.prediction_kind
from public.hod_editions e
cross join (values
  ('Football',      'football',   'football',   'sports_soccer',     1,  '{"kind":"group_knockout","qualifiers":3,"third_place":true}', 2, 45, 'score'),
  ('Basketball',    'basketball', 'basketball', 'sports_basketball', 2,  '{"kind":"group_knockout","qualifiers":4,"third_place":true}', 4, 10, 'score'),
  ('Volleyball',    'volleyball', 'volleyball', 'sports_volleyball', 3,  '{"kind":"group_knockout","qualifiers":4,"third_place":true}', 0, 0,  'score'),
  ('Chess',         'chess',      'chess',      'extension',         4,  '{"kind":"league"}', 0, 0, 'outcome'),
  ('Scrabble',      'scrabble',   'scrabble',   'spellcheck',        5,  '{"kind":"league"}', 0, 0, 'score'),
  ('Ludo',          'ludo',       'ludo',       'casino',            6,  '{"kind":"league"}', 0, 0, 'winner'),
  ('Athletics',     'athletics',  'athletics',  'directions_run',    7,  '{"kind":"placing"}', 0, 0, 'winner'),
  ('FIFA',          'fifa',       'fifa',       'sports_esports',    8,  '{"kind":"league"}', 2, 6, 'score'),
  ('eFootball',     'efootball',  'efootball',  'sports_esports',    9,  '{"kind":"league"}', 2, 6, 'score'),
  ('Call of Duty',  'cod',        'cod',        'military_tech',    10,  '{"kind":"league"}', 0, 0, 'winner')
) as v(name, slug, preset, icon, sort, format, clock_periods, clock_minutes, prediction_kind)
where e.slug = 'hod-games-test';

-- ---------- Teams ----------
-- Five levels per sport. Football's 400 level is `entry = 'knockout'`: it skips the group and is the
-- only case where `knockoutSize` counts a seeded side instead of a qualifier.
insert into public.hod_teams (sport_id, level, name, entry)
select
  s.id,
  v.level,
  v.level::text || ' Level',
  case when s.slug = 'football' and v.level = 400 then 'knockout' else 'group' end
from public.hod_sports s
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
cross join (values (100), (200), (300), (400), (500)) as v(level);

-- ---------- Squads ----------
-- Enough players to fill both POTM shortlists, plus a captain per football side.
insert into public.hod_players (team_id, full_name, jersey_no, role, is_captain)
select t.id, v.full_name, v.jersey_no, v.role, v.is_captain
from public.hod_teams t
join public.hod_sports s on s.id = t.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
join (values
  (100, 'Chidi Okonkwo',  1, 'Goalkeeper', true),
  (100, 'Tunde Bakare',   7, 'Midfielder', false),
  (100, 'Samuel Achike',  9, 'Forward',    false),
  (100, 'Blessing Eze',  11, 'Winger',     false),
  (200, 'Ibrahim Musa',   1, 'Goalkeeper', true),
  (200, 'Femi Adeyemi',   6, 'Defender',   false),
  (200, 'Ngozi Umeh',     8, 'Midfielder', false),
  (200, 'Kelechi Obi',   10, 'Forward',    false)
) as v(level, full_name, jersey_no, role, is_captain)
  on v.level = t.level
where s.slug = 'football';

-- ---------- Fixtures: group and league ----------
-- One row per pair, home always the lower level, so the table reads the same way twice. League sports
-- use the `group` stage; the schema has no separate stage for them.
insert into public.hod_matches
  (sport_id, stage, slot, home_team_id, away_team_id, starts_at, venue, status)
select
  s.id,
  'group',
  row_number() over (partition by s.id order by h.level, a.level)::smallint,
  h.id,
  a.id,
  timestamptz '2026-11-30 09:00:00+01'
    + (row_number() over (partition by s.id order by h.level, a.level) - 1) * interval '45 minutes'
    + (s.sort - 1) * interval '1 day',
  'Sports Complex',
  'scheduled'
from public.hod_sports s
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
join public.hod_teams h on h.sport_id = s.id and h.entry = 'group'
join public.hod_teams a on a.sport_id = s.id and a.entry = 'group' and a.level > h.level
where s.format->>'kind' in ('group_knockout', 'league');

-- ---------- Fixtures: knockout ----------
-- Empty sides are the normal generated state: `applyResults` fills them from the group table once the
-- group is complete. Four teams means two semis, a final and a third-place match.
insert into public.hod_matches
  (sport_id, stage, slot, starts_at, venue, status)
select
  s.id,
  v.stage,
  v.slot,
  timestamptz '2026-12-03 14:00:00+01',
  'Sports Complex',
  'scheduled'
from public.hod_sports s
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
cross join (values
  ('semi', 1::smallint), ('semi', 2::smallint), ('final', 1::smallint), ('third', 1::smallint)
) as v(stage, slot)
where s.format->>'kind' = 'group_knockout';

-- The seeded level takes the home side of the first semi, which is what the generator writes.
update public.hod_matches m
set home_team_id = t.id
from public.hod_sports s
join public.hod_teams t on t.sport_id = s.id and t.entry = 'knockout'
where m.sport_id = s.id and m.stage = 'semi' and m.slot = 1;

-- ---------- Athletics: the finishing order ----------
insert into public.hod_placements (sport_id, team_id, place)
select t.sport_id, t.id, (row_number() over (order by t.level))::smallint
from public.hod_teams t
join public.hod_sports s on s.id = t.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
where s.slug = 'athletics';

-- ---------- Sponsors ----------
insert into public.hod_sponsors (edition_id, name, link_url, sort)
select e.id, v.name, 'https://example.com', v.sort
from public.hod_editions e
cross join (values ('Campus Bank', 1), ('Naija Prints', 2)) as v(name, sort)
where e.slug = 'hod-games-test';

-- ---------- Results ----------
-- Football's first group match is finished 2-1. It is the fixture the prediction league answers on, so
-- the score is hard-coded rather than derived: points are only readable against a known result.
with target as (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
  where s.slug = 'football' and m.stage = 'group' and m.slot = 1
)
update public.hod_matches m
set status = 'final',
    home_score = 2,
    away_score = 1,
    photo_url = 'https://drive.google.com/drive/folders/hod-games-test-album'
from target
where m.id = target.id;

-- A live match for the strip. Kick-off is in the past so the live state reads sensibly.
with target as (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
  where s.slug = 'football' and m.stage = 'group' and m.slot = 2
)
-- ...and it is 22 minutes into the first half, so the public clock has something to count. The start is banked
-- rather than stored as elapsed: `clock_offset_seconds` is 0 and the running start is 22 minutes ago.
update public.hod_matches m
set status = 'live',
    home_score = 1,
    away_score = 0,
    starts_at = now() - interval '25 minutes',
    clock_period = 1,
    clock_offset_seconds = 0,
    clock_started_at = now() - interval '22 minutes',
    clock_running = true
from target
where m.id = target.id;

-- A second finished fixture, so the *open* ballot below sits on a match the vote handler accepts. It refuses a
-- vote on anything not marked final, and a seed that pointed the open ballot at the live game made a working
-- vote page look broken: the shortlist rendered and the submit was turned away.
with target as (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
  where s.slug = 'football' and m.stage = 'group' and m.slot = 3
)
update public.hod_matches m
set status = 'final',
    home_score = 1,
    away_score = 1
from target
where m.id = target.id;

-- A finished chess match, so the outcome card has a result to grade against. Chess scores are board points,
-- and five boards sum to 2.5-2.5: a draw pick pays 3 and either side's win pays nothing.
with target as (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
  where s.slug = 'chess' and m.stage = 'group' and m.slot = 1
)
update public.hod_matches m
set status = 'final',
    home_score = 2.5,
    away_score = 2.5
from target
where m.id = target.id;

-- ---------- Segment sheet ----------
-- The chess result written board by board, so the match centre's Boards table and the 2.5-2.5 total are the
-- same five rows rather than two unrelated numbers. Two wins each and a drawn board is the arithmetic.
insert into public.hod_match_segments (match_id, segment_no, home, away, note)
select m.id, v.segment_no, v.home, v.away, v.note
from public.hod_matches m
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
join (values
  (1::smallint, 1::numeric,   0::numeric,  'Home won on board 1'),
  (2::smallint, 1::numeric,   0::numeric,  'Home won on board 2'),
  (3::smallint, 0.5::numeric, 0.5::numeric, 'Drawn board'),
  (4::smallint, 0::numeric,   1::numeric,  'Away won on board 4'),
  (5::smallint, 0::numeric,   1::numeric,  'Away won on board 5')
) as v(segment_no, home, away, note) on true
where s.slug = 'chess' and m.stage = 'group' and m.slot = 1;

-- ---------- Match events ----------
-- The finished football match's 2-1, spelled out, so the timeline on /hod-games/match/:id has goals in the
-- right order and the live match has one to animate. Minutes are what the clock would have read.
insert into public.hod_match_events (match_id, team_id, player_id, kind, minute, note)
select m.id, p.team_id, p.id, v.kind, v.minute, v.note
from (values
  ('Chidi Okonkwo', 'goal',   12::smallint, 'Tap-in from a low cross'),
  ('Tunde Bakare',  'goal',   34::smallint, 'Free-kick, top corner'),
  ('Femi Adeyemi',  'yellow', 45::smallint, null),
  ('Ibrahim Musa',  'goal',   61::smallint, 'Header from a corner'),
  ('Samuel Achike', 'goal',    8::smallint, null)
) as v(full_name, kind, minute, note)
join public.hod_players p on p.full_name = v.full_name
join public.hod_teams t on t.id = p.team_id
join public.hod_sports s on s.id = t.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
join public.hod_matches m
  on m.sport_id = s.id
 and m.stage = 'group'
 and m.slot = case when v.full_name = 'Samuel Achike' then 2 else 1 end
where s.slug = 'football';

-- ---------- Prediction league ----------
-- Device hashes are the real key shape (64 lowercase hex characters); a browser cannot resume as any of
-- these without the same token in localStorage, which these rows deliberately do not hand out.
insert into public.hod_prediction_entrants (edition_id, device_hash, nickname, level, hidden)
select e.id, v.device_hash, v.nickname, v.level, v.hidden
from public.hod_editions e
cross join (values
  (repeat('a', 64), 'Exact Ada',   100, false),
  (repeat('b', 64), 'Result Bola', 200, false),
  (repeat('c', 64), 'Chika Zero',  300, false),
  (repeat('d', 64), 'Hidden Dele', 400, true)
) as v(device_hash, nickname, level, hidden)
where e.slug = 'hod-games-test';

insert into public.hod_predictions (entrant_id, match_id, home_score, away_score)
select en.id, m.id, v.home_score, v.away_score
from public.hod_prediction_entrants en
join public.hod_editions e on e.id = en.edition_id and e.slug = 'hod-games-test'
join (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e2 on e2.id = s.edition_id and e2.slug = 'hod-games-test'
  where s.slug = 'football' and m.stage = 'group' and m.slot = 1
) m on true
join (values
  (repeat('a', 64), 2::smallint, 1::smallint),  -- exact: 3
  (repeat('b', 64), 3::smallint, 2::smallint),  -- right result: 1
  (repeat('c', 64), 1::smallint, 2::smallint),  -- wrong: 0
  (repeat('d', 64), 1::smallint, 1::smallint)   -- wrong, and hidden from the board: 0
) as v(device_hash, home_score, away_score) on v.device_hash = en.device_hash;

-- Chess picks are a shape, not a scoreline, so they go in the pick column. The draw is worth 3 to Ada and
-- nothing to Bola, which is the visible difference between the two prediction kinds on the leaderboard.
insert into public.hod_predictions (entrant_id, match_id, pick)
select en.id, m.id, v.pick
from public.hod_prediction_entrants en
join public.hod_editions e on e.id = en.edition_id and e.slug = 'hod-games-test'
join (
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e2 on e2.id = s.edition_id and e2.slug = 'hod-games-test'
  where s.slug = 'chess' and m.stage = 'group' and m.slot = 1
) m on true
join (values
  (repeat('a', 64), 'draw'),  -- exact: 3
  (repeat('b', 64), 'home')   -- wrong: 0
) as v(device_hash, pick) on v.device_hash = en.device_hash;

-- ---------- Player of the Match: one revealed, one open ----------
-- Revealed on the finished match, so `hod_potm_tally` and `hod_potm_winners` return something.
insert into public.hod_potm_ballots (match_id, closes_at, revealed_at)
select m.id, now() + interval '1 hour', now() - interval '5 minutes'
from public.hod_matches m
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
where s.slug = 'football' and m.stage = 'group' and m.slot = 1;

insert into public.hod_potm_nominees (match_id, player_id, display_name, sort)
select b.match_id, p.id, p.full_name, (row_number() over (order by p.jersey_no))::smallint
from public.hod_potm_ballots b
join public.hod_matches m on m.id = b.match_id
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
join public.hod_teams t on t.sport_id = s.id and t.level = 100
join public.hod_players p on p.team_id = t.id
where s.slug = 'football' and b.revealed_at is not null
limit 3;

-- Three votes for the first name, one for the second, none for the third: the sort order is what the
-- tally ties break on, so the seeded result is readable without opening the table.
insert into public.hod_potm_votes (match_id, nominee_id, device_hash)
select n.match_id, n.id, v.device_hash
from public.hod_potm_nominees n
join public.hod_potm_ballots b on b.match_id = n.match_id
join (values
  (1::smallint, repeat('1', 64)),
  (1::smallint, repeat('2', 64)),
  (1::smallint, repeat('3', 64)),
  (2::smallint, repeat('4', 64))
) as v(sort, device_hash) on v.sort = n.sort
where b.revealed_at is not null;

-- A write-in never appears in the tally; it only reaches the public once an admin promotes it.
insert into public.hod_potm_votes (match_id, write_in_name, device_hash)
select b.match_id, 'Blessing Eze', repeat('5', 64)
from public.hod_potm_ballots b
where b.revealed_at is not null;

-- The open ballot on the second finished match: this is the match id that makes /hod-games/vote/:id a real
-- page, and it is final, which is the state the vote handler requires.
insert into public.hod_potm_ballots (match_id, closes_at, revealed_at)
select m.id, now() + interval '2 hours', null
from public.hod_matches m
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
where s.slug = 'football' and m.stage = 'group' and m.slot = 3;

-- Nominees come from the two sides that actually played, so the shortlist reads like the team sheet.
insert into public.hod_potm_nominees (match_id, player_id, display_name, sort)
select b.match_id, p.id, p.full_name, (row_number() over (order by p.jersey_no))::smallint
from public.hod_potm_ballots b
join public.hod_matches m on m.id = b.match_id
join public.hod_teams t on t.id in (m.home_team_id, m.away_team_id)
join public.hod_players p on p.team_id = t.id
where b.revealed_at is null
limit 3;

-- ---------- What you should now see ----------
-- Counts per sport, then the two fan RPCs the public pages call.
select s.slug, s.name, s.preset, s.format->>'kind' as kind, s.prediction_kind,
       count(distinct t.id) as teams, count(distinct m.id) as matches
from public.hod_sports s
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
left join public.hod_teams t on t.sport_id = s.id
left join public.hod_matches m on m.sport_id = s.id
group by s.slug, s.name, s.preset, s.format->>'kind', s.prediction_kind, s.sort
order by s.sort;

select b."position", b.nickname, b.level, b.points, b.exacts, b.played
from public.hod_leaderboard((select id from public.hod_editions where slug = 'hod-games-test')) b
order by b."position";

select t.display_name, t.votes
from public.hod_potm_tally((
  select m.id
  from public.hod_matches m
  join public.hod_sports s on s.id = m.sport_id
  join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
  where s.slug = 'football' and m.stage = 'group' and m.slot = 1
)) t;

-- The open ballots, with the URL that votes on them. The vote page is keyed by match id, so this is
-- the only way to reach it without opening a fixture and clicking through.
select m.id as match_id,
       s.name as sport,
       '/hod-games/vote/' || m.id as vote_url,
       '/hod-games/match/' || m.id as match_url,
       b.closes_at
from public.hod_potm_ballots b
join public.hod_matches m on m.id = b.match_id
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
where b.revealed_at is null;

-- The clock and the event log, per football fixture: the live match should read as running with 22 banked
-- minutes behind it, and the finished one should carry four events.
select m.stage, m.slot, m.status,
       m.clock_period, m.clock_offset_seconds, m.clock_running,
       (select count(*) from public.hod_match_events ev where ev.match_id = m.id) as events
from public.hod_matches m
join public.hod_sports s on s.id = m.sport_id
join public.hod_editions e on e.id = s.edition_id and e.slug = 'hod-games-test'
where s.slug = 'football'
order by m.slot;

commit;

-- ---------- Teardown ----------
-- delete from public.hod_editions where slug = 'hod-games-test';
-- update public.feature_flags set enabled = false where key in ('hod_games', 'hod_fan');
--
-- The delete takes every sport, team, player, fixture, placement, sponsor, ballot, vote and prediction
-- with it. Re-seeding writes one audit row per deleted sport and team through `log_change`, so a
-- repeated run leaves a trail; that is the audit table working, not duplicate data.
