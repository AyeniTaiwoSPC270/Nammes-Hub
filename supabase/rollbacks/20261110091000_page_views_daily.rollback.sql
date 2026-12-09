-- Undo the schedule first, or it fires against a function that no longer exists. A project that never scheduled it
-- should not fail the rollback, so the unschedule is allowed to find nothing.
do $$ begin perform cron.unschedule('retention-sweep'); exception when others then null; end $$;

drop function if exists public.run_retention_sweep();
drop table if exists public.page_views_daily;

-- Rows the sweep already deleted are not restored here; that is what the nightly dump is for.
