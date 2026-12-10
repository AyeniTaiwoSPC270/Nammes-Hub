-- The funnel spine: seven named moments, written only through record_funnel_event().
--
-- Same posture as page_views (20261026120000_analytics.sql): one security-definer writer, nobody
-- inserts through PostgREST, and the browser sends a session-scoped visitor id rather than anything
-- that identifies a person. The props are a closed set -- a free-form jsonb is how a funnel table
-- turns into a shadow analytics product with somebody's email in it six months later.
--
-- The seven events are the ones the program can act on: arriving, opening an outline, using the
-- CGPA calculator, joining a quiz, finishing a quiz, submitting CBT, voting in the awards.

create table public.funnel_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  event text not null check (char_length(event) <= 60),
  props jsonb not null default '{}',
  -- Nullable on purpose: an anonymous visitor has no user id and still counts.
  user_id uuid references auth.users (id) on delete set null,
  visitor text check (visitor is null or visitor ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
);

create index funnel_events_at_idx on public.funnel_events (at);
create index funnel_events_event_at_idx on public.funnel_events (event, at);

alter table public.funnel_events enable row level security;

create policy funnel_events_select_admin on public.funnel_events
  for select to authenticated using ((select public.is_admin()));

revoke all on public.funnel_events from anon, authenticated;
grant select on public.funnel_events to authenticated;

-- Validation lives here because the anon key reaches this function: a browser rule is a suggestion.
-- Anything unrecognised is dropped, not repaired into something plausible.
create or replace function public.record_funnel_event(
  p_event text,
  p_props jsonb default '{}',
  p_visitor text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_props jsonb := '{}'::jsonb;
begin
  if p_event is null or p_event not in (
    'hub_view', 'outlines_open', 'cgpa_calculate', 'quiz_join', 'quiz_complete', 'cbt_submit', 'award_vote'
  ) then
    return;
  end if;

  -- One allowed key. Everything else in the payload is discarded rather than stored: a funnel count
  -- does not need to know which course it was, and the moment it does, it is a different product.
  if coalesce(p_props, '{}'::jsonb) ? 'page' then
    v_props := jsonb_build_object('page', left(coalesce(p_props->>'page', ''), 120));
  end if;

  insert into public.funnel_events (event, props, user_id, visitor)
  values (
    p_event,
    v_props,
    auth.uid(),
    case
      when p_visitor ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_visitor
      else null
    end
  );
end $$;

revoke execute on function public.record_funnel_event(text, jsonb, text) from public;
grant execute on function public.record_funnel_event(text, jsonb, text) to anon, authenticated;

-- The dashboard's one read. Admin-only, and it returns counts rather than rows: the card is a
-- direction, not a way to look up what one student did.
create or replace function public.funnel_summary(p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_events jsonb;
  v_actives bigint;
  v_engaged bigint;
begin
  if not public.is_admin() then
    return '{}'::jsonb;
  end if;

  with windowed as (
    select event, coalesce(user_id::text, visitor) as who
    from public.funnel_events
    where at >= p_from::timestamptz
      and at < (p_to + 1)::timestamptz
  ),
  per_person as (
    select who, count(*) as total from windowed where who is not null group by 1
  )
  select
    coalesce((select jsonb_object_agg(event, n) from (select event, count(*) n from windowed group by 1) e), '{}'::jsonb),
    coalesce((select count(*) from per_person), 0),
    coalesce((select count(*) from per_person where total >= 3), 0)
  into v_events, v_actives, v_engaged;

  return jsonb_build_object(
    'events', v_events,
    'actives', v_actives,
    'engaged', v_engaged,
    'from', p_from,
    'to', p_to
  );
end $$;

revoke execute on function public.funnel_summary(date, date) from public;
grant execute on function public.funnel_summary(date, date) to authenticated;

-- The 13-month sweep now covers funnel_events too. The whole function is restated because that is
-- how a replacement is written in SQL; the existing loops are copied verbatim so the sweep keeps
-- doing exactly what it did before.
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
  v_funnel bigint := 0;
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

  loop
    delete from public.funnel_events
    where ctid in (
      select ctid from public.funnel_events
      where at < now() - interval '13 months'
      limit v_batch
    );
    get diagnostics v_batch_rows = row_count;
    v_funnel := v_funnel + v_batch_rows;
    exit when v_batch_rows = 0;
  end loop;

  insert into public.audit_log (action, entity, entity_id, after)
  values (
    'retention-sweep',
    'retention-sweep',
    v_yesterday::text,
    jsonb_build_object(
      'rolled_up', v_rolled,
      'page_views_deleted', v_views,
      'practice_runs_deleted', v_practice,
      'funnel_events_deleted', v_funnel
    )
  );

  return jsonb_build_object(
    'rolled_up', v_rolled,
    'page_views_deleted', v_views,
    'practice_runs_deleted', v_practice,
    'funnel_events_deleted', v_funnel
  );
end $$;
