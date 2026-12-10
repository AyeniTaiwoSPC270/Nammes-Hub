-- Reverses 20261210130000_funnel_events.sql.
-- DESTRUCTIVE: drops every recorded funnel event. Export the table first if the numbers matter.
-- The retention sweep is restored to its pre-funnel body, because a function that deletes from a
-- table which no longer exists fails the whole sweep, not just that loop.

drop table if exists public.funnel_events;

drop function if exists public.record_funnel_event(text, jsonb, text);
drop function if exists public.funnel_summary(date, date);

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
