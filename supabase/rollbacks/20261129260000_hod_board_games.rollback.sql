-- Back to two-level boards. The recorded games go with the tables: without them there is nowhere to hold a
-- four-level result, and `board_games` goes too so no sport can claim a format the schema cannot store.

drop trigger if exists hod_board_games_audit_del on public.hod_board_games;
drop table if exists public.hod_board_seats;
drop table if exists public.hod_board_games;
alter table public.hod_sports drop column if exists board_games;
