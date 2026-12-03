-- Force-delete every piece of merch data.
--
-- Admin → Merch → Danger zone calls this through /api/merch-purge, which empties the two Storage
-- buckets first and then calls this function. It is not a reset of the feature: the tables, functions,
-- buckets, templates and the hourly expiry job all stay, so the next drop needs no migration. What
-- goes is the data — every item, choice and order, the merch audit rows, any queued merch emails,
-- and the flag is switched off so the public page disappears at the same time.
--
-- The Storage files cannot be removed from SQL (deleting a row from storage.objects leaves the object
-- itself in place), which is why the handler does that half with the service role.
--
-- Being callable from an authenticated session means the function re-checks the caller itself; it
-- must never become `security invoker` behind RLS, because deleting every order is not a permission
-- the tables grant anybody.

create or replace function public.merch_purge_all()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_orders integer;
  v_variants integer;
  v_items integer;
  v_emails integer;
  v_audit integer;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;

  select count(*) into v_orders from public.merch_orders;
  select count(*) into v_variants from public.merch_variants;
  select count(*) into v_items from public.merch_items;

  -- Orders first: merch_orders.item_id is `on delete restrict`, so the items cannot go while an order
  -- points at one. The order-delete trigger puts held stock back before the variants disappear.
  delete from public.merch_orders;
  delete from public.merch_items; -- variants cascade

  -- audit_log has no foreign key to the orders, so its merch rows would be left pointing at records
  -- that no longer exist. The whole trail goes: a status history for a deleted order is not a record.
  delete from public.audit_log where entity = 'merch_orders';
  get diagnostics v_audit = row_count;

  -- Queued only: sent mail is gone from this table by then. dedupe_key is the one column every merch
  -- producer writes with a `merch:` prefix, so nothing else is touched.
  delete from public.email_outbox where dedupe_key like 'merch:%';
  get diagnostics v_emails = row_count;

  update public.feature_flags set enabled = false where key = 'merch';

  return jsonb_build_object(
    'items', v_items,
    'variants', v_variants,
    'orders', v_orders,
    'emails', v_emails,
    'auditRows', v_audit
  );
end $$;

revoke execute on function public.merch_purge_all() from public, anon;
grant execute on function public.merch_purge_all() to authenticated;
