-- Back to "counts only after the reveal". Dropping the column is what restores the rule; the function below
-- is put back to its pre-live form so a re-applied migration and a rollback cannot disagree.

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

alter table public.hod_potm_ballots drop column live_tally;
