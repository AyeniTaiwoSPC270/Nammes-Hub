-- The purge ran as the service role, where auth.uid() is null, so is_admin() was false and every
-- attempt raised 'Admins only.' after the Storage files had already been removed.
--
-- The caller is now passed in: the handler verifies the bearer token, finds the admins row and its
-- MFA level, then hands this function that user's id. The function still refuses an id that is not
-- an admin, and execute is revoked from every browser role, so a session cannot call it with
-- somebody else's id. auth.uid() cannot be used here -- a service-role request carries no subject.

drop function if exists public.merch_purge_all();

create or replace function public.merch_purge_all(p_actor uuid)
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
  if p_actor is null
     or not exists (select 1 from public.admins where user_id = p_actor) then
    raise exception 'Admins only.';
  end if;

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

revoke execute on function public.merch_purge_all(uuid) from public, anon, authenticated;
grant execute on function public.merch_purge_all(uuid) to service_role;
