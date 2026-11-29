-- HOD Games: an admin may show the Player of the Match count before the reveal.
--
-- The original rule was absolute — a visible tally steers the vote — and it is still the default. But the
-- organiser at a live venue often wants the room to see the race while it is running, and the alternative
-- (revealing the result to show a number) ends the vote to display it. So it becomes a per-ballot switch:
-- off means the tally is secret until `revealed_at`, exactly as before.
--
-- `hod_potm_tally` is replaced rather than duplicated so there is still one definition of "may this count
-- be read". Only the revealed test changes.

alter table public.hod_potm_ballots
  add column live_tally boolean not null default false;

comment on column public.hod_potm_ballots.live_tally is
  'When true, hod_potm_tally returns counts before revealed_at. Off by default: a visible tally steers the vote.';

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
    and (b.revealed_at is not null or b.live_tally)
    and coalesce((select enabled from public.feature_flags where key = 'hod_fan'), false)
  group by n.id, n.display_name, n.sort
  order by count(v.id) desc, n.sort, n.display_name
$$;

revoke execute on function public.hod_potm_tally(uuid) from public;
grant execute on function public.hod_potm_tally(uuid) to anon, authenticated;
