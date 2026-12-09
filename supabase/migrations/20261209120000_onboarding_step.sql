-- First-run tour state.
--
-- null  = the account has never finished or skipped the tour
-- 0     = it has (the only value the app writes; a smallint leaves room for a future multi-part tour)
--
-- Existing rows are backfilled to 0 on purpose. The tour is for a new student's first minutes on the
-- site, and a returning account that has used the Hub for months should not be walked through it by the
-- next deploy. A new signup inserts null and sees it exactly once.
alter table public.profiles add column if not exists onboarding_step smallint;

update public.profiles set onboarding_step = 0 where onboarding_step is null;

-- Profiles have no UPDATE policy or grant — every client write already goes through a security-definer
-- RPC (set_own_full_name, set_own_entry_year, ...). This follows the same shape rather than widening the
-- table's grants for one boolean-like field. No argument: the only transition is "done".
create or replace function public.set_own_onboarding_step()
returns void
language sql
security definer
set search_path to 'public'
as $$
  update public.profiles set onboarding_step = 0 where user_id = auth.uid();
$$;

grant execute on function public.set_own_onboarding_step() to authenticated;
