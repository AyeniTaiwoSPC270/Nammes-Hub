-- Undo for 20261201120000_merch.sql.
--
-- The order rows, item rows and receipt files are deleted. Export the CSV lists first if the drop
-- has already run and the records matter -- there is nothing in this file that can bring them back.

select cron.unschedule('merch-expiry');

-- Triggers before the functions they call: dropping a function a live trigger still points at is an
-- error, and the table cannot go first because several functions return merch_orders as their type.
drop trigger if exists merch_orders_release on public.merch_orders;
drop trigger if exists merch_orders_transition on public.merch_orders;
drop trigger if exists merch_orders_audit on public.merch_orders;
drop trigger if exists merch_orders_touch on public.merch_orders;
drop trigger if exists merch_items_touch on public.merch_items;
drop trigger if exists merch_variants_touch on public.merch_variants;

drop function if exists public.merch_purge_all(uuid);
drop function if exists public.merch_purge_all();
drop function if exists public.run_merch_expire();
drop function if exists public.merch_expire_stale();
drop function if exists public.merch_cancel(uuid, text);
drop function if exists public.merch_set_collected(uuid);
drop function if exists public.merch_set_ready(uuid);
drop function if exists public.merch_set_note(uuid, text);
drop function if exists public.merch_reject_receipt(uuid, text);
drop function if exists public.merch_confirm_paid(uuid, text);
drop function if exists public.merch_submit_receipt(uuid, text);
drop function if exists public.merch_book(uuid, uuid, int, text, text);
drop function if exists public.merch_release_stock(uuid, int);
drop function if exists public.merch_new_order_code();
drop function if exists public.merch_order_audit();
drop function if exists public.merch_orders_release_on_delete();
drop function if exists public.merch_orders_enforce_transition();
drop function if exists public.merch_transition_allowed(text, text);
drop function if exists public.touch_merch_updated_at();

drop table if exists public.merch_orders;
drop table if exists public.merch_variants;
drop table if exists public.merch_items;

delete from public.feature_flags where key = 'merch';
delete from public.email_templates where template_id in (
  'merch_booked', 'merch_paid', 'merch_receipt_rejected', 'merch_ready', 'merch_cancelled_or_expired'
);

drop policy if exists merch_images_public_select on storage.objects;
drop policy if exists merch_images_admin_insert on storage.objects;
drop policy if exists merch_images_admin_update on storage.objects;
drop policy if exists merch_images_admin_delete on storage.objects;
drop policy if exists merch_receipts_owner_insert on storage.objects;
drop policy if exists merch_receipts_owner_select on storage.objects;
drop policy if exists merch_receipts_owner_delete on storage.objects;
delete from storage.objects where bucket_id in ('merch-images', 'merch-receipts');
delete from storage.buckets where id in ('merch-images', 'merch-receipts');

-- Put the seen-table category check back to the set the previous migration installed.
alter table public.admin_inbox_seen drop constraint if exists admin_inbox_seen_category_check;
alter table public.admin_inbox_seen
  add constraint admin_inbox_seen_category_check check (category in
    ('submissions', 'messages', 'reports', 'feedback', 'responses', 'reviews', 'errors', 'announcements'));

-- admin_inbox is shared with every other source, so the rollback puts back the definition the
-- previous migration installed. Leaving the merch branch in place would make the bell raise on a
-- dropped table for every admin, which is worse than a feature that is merely gone.
create or replace function public.admin_inbox()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_owner boolean := public.is_owner();
  v_items jsonb;
  v_categories jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can read the admin inbox.';
  end if;

  with sources as (
    select 'submissions'::text as category,
           s.id::text as id,
           'New course material submission'::text as title,
           s.title as detail,
           s.created_at
      from public.outline_submissions s
     where s.status = 'pending'
       and s.created_at > now() - interval '30 days'

    union all
    select 'messages'::text as category, m.id::text, 'New contact message',
           coalesce(nullif(m.name, ''), m.email), m.created_at
      from public.contact_messages m
     where m.kind = 'message'
       and m.created_at > now() - interval '30 days'

    union all
    select 'reports'::text as category, m.id::text, 'New problem report',
           coalesce(nullif(m.page_title, ''), m.page_url), m.created_at
      from public.contact_messages m
     where m.kind = 'report'
       and m.created_at > now() - interval '30 days'

    union all
    select 'feedback'::text as category, f.id::text,
           'Rating ' || f.rating || '/5',
           coalesce(nullif(f.message, ''), nullif(f.category, ''), ''), f.created_at
      from public.hub_feedback f
     where f.created_at > now() - interval '30 days'

    union all
    select 'responses'::text as category, r.id::text, 'New form response',
           coalesce(f.title, 'Form'), r.submitted_at
      from public.form_responses r
      left join public.forms f on f.id = r.form_id
     where r.submitted_at > now() - interval '30 days'

    union all
    select 'reviews'::text as category, c.id::text, 'Change awaiting approval',
           c.entity_type || ' ' || c.action, c.created_at
      from public.change_requests c
     where v_owner
       and c.status = 'pending'
       and c.created_at > now() - interval '30 days'

    union all
    select 'errors'::text as category, e.id::text, 'Server error',
           e.route || ' — ' || e.message, e.at
      from public.error_log e
     where v_owner
       and e.at > now() - interval '30 days'

    union all
    select 'announcements'::text as category, a.id::text, a.title, a.body, a.created_at
      from public.admin_announcements a
     where a.created_at > now() - interval '30 days'
  ),
  ranked as (
    select category, id, title, detail, created_at,
           row_number() over (partition by category order by created_at desc, id desc) as rn
      from sources
  )
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'category', category,
               'id', id,
               'title', title,
               'detail', detail,
               'createdAt', created_at
             )
             order by created_at desc
           ),
           '[]'::jsonb
         )
    into v_items
    from ranked
   where rn <= 10;

  with totals as (
    select 'submissions' as category,
           count(*)::int as outstanding
      from public.outline_submissions
     where status = 'pending'

    union all
    select 'messages', 0

    union all
    select 'reports', count(*)::int
      from public.contact_messages
     where kind = 'report' and handled_at is null

    union all
    select 'feedback', count(*)::int
      from public.hub_feedback
     where not handled

    union all
    select 'responses', 0

    union all
    select 'reviews', count(*)::int
      from public.change_requests
     where v_owner and status = 'pending'

    union all
    select 'errors', 0

    union all
    select 'announcements', 0
  ),
  visible as (
    select t.category, t.outstanding, s.seen_at
      from totals t
      left join public.admin_inbox_seen s
        on s.user_id = auth.uid()
       and s.category = t.category
     where t.category not in ('reviews', 'errors') or v_owner
  )
  select coalesce(
           jsonb_object_agg(
             category,
             jsonb_build_object('outstanding', outstanding, 'seenAt', seen_at)
           ),
           '{}'::jsonb
         )
    into v_categories
    from visible;

  return jsonb_build_object('categories', v_categories, 'items', v_items);
end;
$$;
