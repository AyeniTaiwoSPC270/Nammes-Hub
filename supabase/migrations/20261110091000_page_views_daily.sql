-- Keeps `page_views` and `quiz_practice_runs` bounded.
--
-- `page_views` gains a row per pageview, forever: twelve months of a busy week is millions of rows behind every
-- dashboard count. The rollup table keeps the durable answer -- one row per day per path -- and the raw rows are then
-- only needed for the short window the dashboard's "last 90 days" view and the visitor graph actually read.
--
-- `quiz_practice_runs` keeps a row per practice attempt with its answers. Two years is well past any use: the leader
-- board only reads finished runs, and nobody compares their score with a run from three sessions ago.
--
-- The day is cut in Africa/Lagos, not UTC, for the same reason `docs` gives for reminders: a view at 00:30 Lagos is
-- 23:30 UTC the day before, and a UTC day boundary would file it under the wrong date on a Nigerian dashboard.
--
-- Retention is deliberately visible: the sweep writes one `audit_log` row with what it rolled up and deleted, so a
-- number that moves unexpectedly has a row saying when and how much. It never runs against a table without a WHERE.

create table if not exists public.page_views_daily (
  day date not null,
  path text not null,
  views bigint not null default 0,
  primary key (day, path)
);

alter table public.page_views_daily enable row level security;
revoke all on public.page_views_daily from anon, authenticated;
grant select on public.page_views_daily to authenticated;

drop policy if exists page_views_daily_select_admin on public.page_views_daily;
create policy page_views_daily_select_admin on public.page_views_daily
  for select to authenticated using ((select public.is_admin()));

create or replace function public.run_retention_sweep()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch constant integer := 50000;
  v_yesterday date := (now() at time zone 'Africa/Lagos')::date - 1;
  v_rolled integer := 0;
  v_views bigint := 0;
  v_practice bigint := 0;
  v_batch_rows integer := 0;
begin
  -- Roll up every complete day that is not yet in the summary. Re-running is cheap and idempotent: yesterday's row is
  -- replaced, which also corrects a day whose raw rows arrived late.
  insert into public.page_views_daily (day, path, views)
  select (at at time zone 'Africa/Lagos')::date, path, count(*)
  from public.page_views
  where (at at time zone 'Africa/Lagos')::date <= v_yesterday
  group by 1, 2
  on conflict (day, path) do update set views = excluded.views;
  get diagnostics v_rolled = row_count;

  loop
    delete from public.page_views
    where ctid in (
      select ctid from public.page_views
      where at < now() - interval '13 months'
      limit v_batch
    );
    get diagnostics v_batch_rows = row_count;
    v_views := v_views + v_batch_rows;
    exit when v_batch_rows = 0;
  end loop;

  loop
    delete from public.quiz_practice_runs
    where ctid in (
      select ctid from public.quiz_practice_runs
      where created_at < now() - interval '2 years'
      limit v_batch
    );
    get diagnostics v_batch_rows = row_count;
    v_practice := v_practice + v_batch_rows;
    exit when v_batch_rows = 0;
  end loop;

  insert into public.audit_log (action, entity, entity_id, after)
  values (
    'retention-sweep',
    'retention-sweep',
    v_yesterday::text,
    jsonb_build_object('rolled_up', v_rolled, 'page_views_deleted', v_views, 'practice_runs_deleted', v_practice)
  );

  return jsonb_build_object('rolled_up', v_rolled, 'page_views_deleted', v_views, 'practice_runs_deleted', v_practice);
end $$;

revoke execute on function public.run_retention_sweep() from public, anon, authenticated;

-- Sundays at 04:30, half an hour after the calendar reminders' :07 and clear of the 03:17 purge and 03:41 quiz
-- cleanup. Weekly, not nightly: the tables it bounds are measured in months, and a nightly sweep would write an
-- audit_log row every night for a week where nothing was old enough to delete.
--
-- `cron.schedule` updates a job of the same name, so a project where it was scheduled by hand keeps this definition
-- rather than gaining a duplicate.
select cron.schedule('retention-sweep', '30 4 * * 0', $$select public.run_retention_sweep()$$);
