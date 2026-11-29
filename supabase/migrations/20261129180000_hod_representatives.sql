-- HOD Games: how many people a level fields, and the detail behind a board game.
--
-- A football level fields eleven, a chess level five, a scrabble level two and ludo has four people at one
-- table. That number was living only in the admin's head, so the desk could not label its score boxes ("Rep 1",
-- "Rep 2") and a page could not say what a seat was. It is a column with a default per preset; the admin
-- changes it and every screen follows.
--
-- A board game's result is not one number per side: ludo is a finishing order (1st-4th, ranked 4/3/2/1) and
-- scrabble is each rep's raw score. `home`/`away` stay the derived level totals so every existing table, share
-- card and standings rule keeps working; `seats` is the detail the totals came from, so the page can show how
-- a 9-5 was built instead of inventing one.

alter table public.hod_sports
  add column representatives smallint not null default 1
    check (representatives between 1 and 15);

alter table public.hod_match_segments
  add column seats jsonb not null default '[]'::jsonb
    check (jsonb_typeof(seats) = 'array');

comment on column public.hod_sports.representatives is
  'How many people a level fields in this sport. A default from the preset (api/_lib/hodPresets.js), editable per sport: it is what the desk labels its seats with.';

comment on column public.hod_match_segments.seats is
  'The detail behind a board-game segment: [{ side, rep, playerId?, place?, score? }]. `home`/`away` remain the derived level totals, so nothing else has to learn about seats.';

-- Backfill to each preset's real shape. A row that already names a preset the map does not know keeps the
-- column default rather than becoming eleven a side by accident.
update public.hod_sports set representatives = case preset
  when 'football' then 11
  when 'basketball' then 5
  when 'volleyball' then 6
  when 'chess' then 5
  when 'scrabble' then 2
  when 'ludo' then 2
  when 'fifa' then 1
  when 'efootball' then 1
  when 'cod' then 4
  when 'athletics' then 1
  else 1
end;
