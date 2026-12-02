-- NAMMES merch, v1: pre-orders and counted ready stock, paid by bank transfer outside the Hub.
--
-- The Hub never handles money. It records an order, shows the account details an admin wrote, stores
-- the receipt in a private bucket, and moves the order through seven statuses an admin (or the clock)
-- is allowed to set. Every student-facing change goes through a SQL function; the orders table grants
-- no direct insert or update to any browser role, so stock and transitions cannot be argued with.
--
-- Statuses and allowed moves live in api/_lib/merchRules.js as well. merchRules.test.js reads the
-- two marked blocks below and fails if they drift, so adding a status means editing both surfaces.

-- ---------- Items and variants ----------

create table public.merch_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 4000),
  image_paths text[] not null default '{}' check (coalesce(array_length(image_paths, 1), 0) <= 6),
  sale_mode text not null check (sale_mode in ('preorder', 'stock')),
  price_ngn integer not null check (price_ngn >= 0),
  preorder_closes_at timestamptz,
  max_per_person integer check (max_per_person is null or max_per_person between 1 and 50),
  unpaid_expiry_days integer not null default 7 check (unpaid_expiry_days between 1 and 60),
  payment_instructions text not null default '' check (length(payment_instructions) <= 4000),
  pickup_note text not null default '' check (length(pickup_note) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'live', 'closed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A pre-order without a deadline is an order nobody can close, so the schema refuses it rather
  -- than leaving the public page to guess.
  constraint merch_items_preorder_deadline check (sale_mode <> 'preorder' or preorder_closes_at is not null)
);

create table public.merch_variants (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.merch_items(id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 60),
  -- Required for ready stock, optional for a pre-order that also caps a variant. Null is the
  -- pre-order default: "produce as many as were booked".
  stock integer check (stock is null or stock >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_id, label)
);

create index merch_variants_item_idx on public.merch_variants (item_id, sort_order);

create table public.merch_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique check (order_code ~ '^NMH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.merch_items(id) on delete restrict,
  variant_id uuid not null references public.merch_variants(id) on delete restrict,
  -- Snapshots: an item's name and price may change, but an order already placed must not.
  item_name text not null,
  variant_label text not null,
  quantity integer not null check (quantity between 1 and 10),
  unit_price_ngn integer not null check (unit_price_ngn >= 0),
  total_ngn integer not null check (total_ngn = unit_price_ngn * quantity),
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  phone text not null check (phone ~ '^0[789][01][0-9]{8}$'),
  status text not null default 'booked'
    check (status in (
      -- merch-statuses:start
      'booked', 'receipt_submitted', 'paid', 'ready', 'collected', 'cancelled', 'expired'
      -- merch-statuses:end
    )),
  receipt_path text,
  receipt_submitted_at timestamptz,
  reject_reason text check (reject_reason is null or length(reject_reason) <= 1000),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 1000),
  admin_note text check (admin_note is null or length(admin_note) <= 1000),
  paid_at timestamptz,
  paid_by uuid references auth.users(id) on delete set null,
  ready_at timestamptz,
  collected_at timestamptz,
  collected_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  -- When the order reached a final status. Receipt retention is measured from this, not from
  -- updated_at, which a later note or a receipt replacement would move.
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index merch_orders_status_idx on public.merch_orders (status, created_at desc);
create index merch_orders_user_idx on public.merch_orders (user_id, created_at desc);
create index merch_orders_item_idx on public.merch_orders (item_id, variant_id);
create index merch_orders_receipt_queue_idx on public.merch_orders (receipt_submitted_at)
  where status = 'receipt_submitted';
create index merch_orders_expiry_idx on public.merch_orders (expires_at)
  where status = 'booked';

-- ---------- Timestamps ----------

create or replace function public.touch_merch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger merch_items_touch before update on public.merch_items
  for each row execute function public.touch_merch_updated_at();
create trigger merch_variants_touch before update on public.merch_variants
  for each row execute function public.touch_merch_updated_at();
create trigger merch_orders_touch before update on public.merch_orders
  for each row execute function public.touch_merch_updated_at();

-- ---------- The transition table ----------
-- The functions below decide who may make a move and what else happens (stock, timestamps). This
-- function is the schema's own answer to "is this a move at all": a hand-written UPDATE that skips
-- the functions still cannot invent a path.

create or replace function public.merch_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
as $$
  select (p_from, p_to) in (
    -- merch-transitions:start
    ('booked', 'receipt_submitted'),
    ('booked', 'paid'),
    ('receipt_submitted', 'paid'),
    ('receipt_submitted', 'booked'),
    ('paid', 'ready'),
    ('ready', 'collected'),
    ('booked', 'cancelled'),
    ('receipt_submitted', 'cancelled'),
    ('paid', 'cancelled'),
    ('ready', 'cancelled'),
    ('booked', 'expired')
    -- merch-transitions:end
  )
$$;

create or replace function public.merch_orders_enforce_transition()
returns trigger
language plpgsql
as $$
begin
  if new.status is distinct from old.status
     and not public.merch_transition_allowed(old.status, new.status) then
    raise exception 'An order cannot move from % to %.', old.status, new.status;
  end if;
  return new;
end $$;

create trigger merch_orders_transition before update of status on public.merch_orders
  for each row execute function public.merch_orders_enforce_transition();

-- A status change is the only thing written to the audit trail, and only the two statuses plus a
-- reason: the row also carries a phone number and a receipt path, and audit_log is not a second
-- copy of the order. `auth.uid()` is still the caller inside a security-definer function.
create or replace function public.merch_order_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_log (actor, action, entity, entity_id, before, after)
  values (
    (select auth.uid()),
    'STATUS',
    'merch_orders',
    new.id::text,
    jsonb_build_object('status', old.status),
    jsonb_build_object(
      'status', new.status,
      'reason', coalesce(nullif(new.cancel_reason, ''), nullif(new.reject_reason, ''))
    )
  );
  return new;
end $$;

create trigger merch_orders_audit after update on public.merch_orders
  for each row when (old.status is distinct from new.status)
  execute function public.merch_order_audit();

-- ---------- Order codes ----------
-- 4 characters from an alphabet with no 0/O or 1/I, so a code read aloud at the handover table or
-- typed into a transfer narration cannot be mistyped into a different order. 32^4 is just over a
-- million, far more than one drop will ever use.

create or replace function public.merch_new_order_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  candidate text;
  i int;
begin
  for attempt in 1..30 loop
    candidate := 'NMH-';
    for i in 1..4 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    if not exists (select 1 from public.merch_orders where order_code = candidate) then
      return candidate;
    end if;
  end loop;
  raise exception 'Could not allocate an order code. Try again.';
end $$;

revoke execute on function public.merch_new_order_code() from public, anon, authenticated;

-- ---------- Stock ----------

create or replace function public.merch_release_stock(p_variant_id uuid, p_quantity int)
returns void
language sql
security definer
set search_path = public
as $$
  update public.merch_variants
     set stock = stock + p_quantity, updated_at = now()
   where id = p_variant_id
     and stock is not null;
$$;

revoke execute on function public.merch_release_stock(uuid, int) from public, anon, authenticated;

-- Deleting an account cascades to its orders. Stock was reserved at booking, so the cascade has to
-- give back whatever an open order still holds; otherwise a deleted account quietly loses the drop a
-- unit. A collected order is a completed sale and is deliberately not released.
create or replace function public.merch_orders_release_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status in ('booked', 'receipt_submitted', 'paid', 'ready') then
    perform public.merch_release_stock(old.variant_id, old.quantity);
  end if;
  return old;
end $$;

create trigger merch_orders_release before delete on public.merch_orders
  for each row execute function public.merch_orders_release_on_delete();

-- ---------- Booking ----------
-- The stock check and the subtraction are one statement under one row lock. Two students tapping
-- Book for the last unit is the exact race this exists to lose gracefully.

create or replace function public.merch_book(
  p_item_id uuid,
  p_variant_id uuid,
  p_quantity int,
  p_full_name text,
  p_phone text
)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := (select auth.uid());
  v_item public.merch_items;
  v_variant public.merch_variants;
  v_qty int := coalesce(p_quantity, 0);
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_open int;
  v_recent int;
  v_held int;
  v_order public.merch_orders;
begin
  if v_user is null then raise exception 'Sign in to book merch.'; end if;
  if v_qty < 1 or v_qty > 10 then raise exception 'Choose between 1 and 10 of one item.'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Enter the name the order should be collected under.';
  end if;

  -- The client normalises this too, but the function is the boundary: a hand-made RPC call must
  -- not store a number that cannot be dialled on collection day.
  if length(v_phone) = 13 and v_phone like '234%' then
    v_phone := '0' || substr(v_phone, 4);
  elsif length(v_phone) = 10 and left(v_phone, 1) in ('7', '8', '9') then
    v_phone := '0' || v_phone;
  end if;
  if v_phone !~ '^0[789][01][0-9]{8}$' then
    raise exception 'Enter a Nigerian mobile number, for example 0803 123 4567.';
  end if;

  select * into v_item from public.merch_items where id = p_item_id and status = 'live';
  if not found then raise exception 'This item is not open for booking.'; end if;
  if v_item.sale_mode = 'preorder'
     and (v_item.preorder_closes_at is null or v_item.preorder_closes_at <= now()) then
    raise exception 'The pre-order deadline has passed.';
  end if;

  -- Lock the variant first. Everything that reads or writes its stock happens after this line.
  select * into v_variant
    from public.merch_variants
   where id = p_variant_id and item_id = v_item.id
   for update;
  if not found then raise exception 'That choice is no longer available.'; end if;
  if v_item.sale_mode = 'stock' and v_variant.stock is null then
    raise exception 'This item is not ready for sale yet.';
  end if;

  -- Per-person limit, counting everything that has not been cancelled or expired. A paid order
  -- still counts: the point is one person, not one unpaid order.
  if v_item.max_per_person is not null then
    select coalesce(sum(quantity), 0) into v_held
      from public.merch_orders
     where user_id = v_user
       and item_id = v_item.id
       and status not in ('cancelled', 'expired');
    if v_held + v_qty > v_item.max_per_person then
      raise exception 'This item is limited to % per person.', v_item.max_per_person;
    end if;
  end if;

  -- The open-order cap is about hoarding stock, not about being slow to pay: a receipt that is
  -- already with an admin still holds a unit, so it counts here too.
  select count(*) into v_open
    from public.merch_orders
   where user_id = v_user
     and status in ('booked', 'receipt_submitted');
  if v_open >= 5 then
    raise exception 'You already have 5 unpaid orders. Pay or cancel one before booking another.';
  end if;

  select count(*) into v_recent
    from public.merch_orders
   where user_id = v_user
     and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'You have booked a lot in the last hour. Try again later.';
  end if;

  if v_variant.stock is not null then
    if v_variant.stock < v_qty then
      raise exception 'Only % left for that choice.', v_variant.stock;
    end if;
    update public.merch_variants
       set stock = stock - v_qty, updated_at = now()
     where id = v_variant.id;
  end if;

  -- If the insert fails after the stock moved (an order-code collision is the realistic case), the
  -- reservation has to go back. Without this the unit disappears from the drop with no order to show
  -- for it, and only a hand-written SQL fix finds it again.
  begin
    insert into public.merch_orders (
      order_code, user_id, item_id, variant_id, item_name, variant_label,
      quantity, unit_price_ngn, total_ngn, full_name, phone, status,
      expires_at
    ) values (
      public.merch_new_order_code(), v_user, v_item.id, v_variant.id, v_item.name, v_variant.label,
      v_qty, v_item.price_ngn, v_item.price_ngn * v_qty, v_name, v_phone, 'booked',
      now() + make_interval(days => v_item.unpaid_expiry_days)
    )
    returning * into v_order;
  exception when others then
    if v_variant.stock is not null then
      perform public.merch_release_stock(v_variant.id, v_qty);
    end if;
    raise;
  end;

  return v_order;
end $$;

revoke execute on function public.merch_book(uuid, uuid, int, text, text) from public, anon;
grant execute on function public.merch_book(uuid, uuid, int, text, text) to authenticated;

-- ---------- Receipt ----------
-- The path is written by the browser into its own folder, so the function re-checks it rather than
-- trusting it. The bucket's policies are the real wall; this is the second lock on the same door.

create or replace function public.merch_submit_receipt(p_order_id uuid, p_path text)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := (select auth.uid());
  v_order public.merch_orders;
  v_uploads int;
begin
  if v_user is null then raise exception 'Sign in to upload a receipt.'; end if;
  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.user_id <> v_user then raise exception 'That is not your order.'; end if;
  if v_order.status not in ('booked', 'receipt_submitted') then
    raise exception 'A receipt cannot be added to this order any more.';
  end if;
  if p_path is null
     or p_path not like (v_user::text || '/' || v_order.id::text || '/%')
     or lower(p_path) !~ '\.(jpg|jpeg|png|webp|pdf)$' then
    raise exception 'That receipt link is not valid.';
  end if;

  -- Five uploads an hour per order. Counted from the audit trail this function already writes, so
  -- there is no fourth table whose only job is a counter.
  select count(*) into v_uploads
    from public.audit_log
   where action = 'RECEIPT_UPLOAD'
     and entity = 'merch_orders'
     and entity_id = v_order.id::text
     and at > now() - interval '1 hour';
  if v_uploads >= 5 then
    raise exception 'You have uploaded several receipts for this order. Wait an hour, or contact an admin.';
  end if;

  update public.merch_orders
     set receipt_path = p_path,
         receipt_submitted_at = now(),
         reject_reason = null,
         status = 'receipt_submitted'
   where id = v_order.id
  returning * into v_order;

  insert into public.audit_log (actor, action, entity, entity_id, before, after)
  values (v_user, 'RECEIPT_UPLOAD', 'merch_orders', v_order.id::text, null,
          jsonb_build_object('path', p_path));

  return v_order;
end $$;

revoke execute on function public.merch_submit_receipt(uuid, text) from public, anon;
grant execute on function public.merch_submit_receipt(uuid, text) to authenticated;

-- ---------- Admin transitions ----------
-- Each one re-checks the admin, and the MFA level, because a security-definer function bypasses
-- the restrictive policies on the table it writes.

create or replace function public.merch_confirm_paid(p_order_id uuid, p_note text default null)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;

  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status not in ('booked', 'receipt_submitted') then
    raise exception 'This order is not waiting for a payment.';
  end if;
  -- A receipt is evidence. Cash or a transfer seen in person has no screenshot, so the admin has to
  -- write down how it was paid -- that note is what a later exco will have to audit against.
  if v_order.status = 'booked' and v_note is null then
    raise exception 'Record how the payment was received.';
  end if;

  update public.merch_orders
     set status = 'paid',
         paid_at = now(),
         paid_by = (select auth.uid()),
         admin_note = coalesce(v_note, admin_note)
   where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

-- The order detail's notes box. It is not a status change, so it does not touch the transition
-- table or the status audit row; it is kept for the next admin who has to work out what happened.
create or replace function public.merch_set_note(p_order_id uuid, p_note text)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;

  update public.merch_orders
     set admin_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_order_id
  returning * into v_order;
  if not found then raise exception 'Order not found.'; end if;
  return v_order;
end $$;

create or replace function public.merch_reject_receipt(p_order_id uuid, p_reason text)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;
  if v_reason is null then raise exception 'Give the student a reason.'; end if;

  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status <> 'receipt_submitted' then
    raise exception 'There is no receipt waiting on this order.';
  end if;

  update public.merch_orders
     set status = 'booked',
         reject_reason = v_reason
   where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

create or replace function public.merch_set_ready(p_order_id uuid)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;

  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status <> 'paid' then raise exception 'Only a paid order can be marked ready.'; end if;

  update public.merch_orders
     set status = 'ready',
         ready_at = now()
   where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

create or replace function public.merch_set_collected(p_order_id uuid)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not public.admin_mfa_ok() then raise exception 'Two-factor verification required.'; end if;

  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if v_order.status <> 'ready' then raise exception 'Mark the order ready before collecting it.'; end if;

  update public.merch_orders
     set status = 'collected',
         collected_at = now(),
         collected_by = (select auth.uid()),
         closed_at = now()
   where id = v_order.id
  returning * into v_order;

  return v_order;
end $$;

-- ---------- Cancelling ----------
-- A student may cancel only before payment. An admin may cancel a paid or ready order too; the
-- refund itself is outside the Hub, so the reason is required and the stock comes back.

create or replace function public.merch_cancel(p_order_id uuid, p_reason text default null)
returns public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := (select auth.uid());
  v_admin boolean := public.is_admin();
  v_order public.merch_orders;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_user is null then raise exception 'Sign in to cancel an order.'; end if;
  if v_admin and not public.admin_mfa_ok() then
    raise exception 'Two-factor verification required.';
  end if;

  select * into v_order from public.merch_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found.'; end if;
  if not v_admin and v_order.user_id <> v_user then
    raise exception 'That is not your order.';
  end if;

  if v_admin then
    if v_order.status not in ('booked', 'receipt_submitted', 'paid', 'ready') then
      raise exception 'This order cannot be cancelled any more.';
    end if;
    if v_reason is null then raise exception 'Give a reason for cancelling.'; end if;
  else
    if v_order.status not in ('booked', 'receipt_submitted') then
      raise exception 'A paid order can only be cancelled by an admin.';
    end if;
  end if;

  update public.merch_orders
     set status = 'cancelled',
         cancel_reason = v_reason,
         closed_at = now()
   where id = v_order.id
  returning * into v_order;

  perform public.merch_release_stock(v_order.variant_id, v_order.quantity);

  return v_order;
end $$;

revoke execute on function public.merch_confirm_paid(uuid, text) from public, anon;
revoke execute on function public.merch_set_note(uuid, text) from public, anon;
revoke execute on function public.merch_reject_receipt(uuid, text) from public, anon;
revoke execute on function public.merch_set_ready(uuid) from public, anon;
revoke execute on function public.merch_set_collected(uuid) from public, anon;
revoke execute on function public.merch_cancel(uuid, text) from public, anon;
grant execute on function public.merch_confirm_paid(uuid, text) to authenticated;
grant execute on function public.merch_set_note(uuid, text) to authenticated;
grant execute on function public.merch_reject_receipt(uuid, text) to authenticated;
grant execute on function public.merch_set_ready(uuid) to authenticated;
grant execute on function public.merch_set_collected(uuid) to authenticated;
grant execute on function public.merch_cancel(uuid, text) to authenticated;

-- ---------- Expiry ----------
-- Only Booked orders expire. A receipt already with an admin waits however long that admin takes,
-- because a slow confirmation must never cost a student their order.

create or replace function public.merch_expire_stale()
returns setof public.merch_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.merch_orders;
  v_updated public.merch_orders;
begin
  for v_order in
    select * from public.merch_orders
     where status = 'booked' and expires_at <= now()
     order by expires_at
     for update skip locked
  loop
    update public.merch_orders
       set status = 'expired',
           closed_at = now()
     where id = v_order.id
    returning * into v_updated;

    perform public.merch_release_stock(v_order.variant_id, v_order.quantity);
    return next v_updated;
  end loop;
end $$;

revoke execute on function public.merch_expire_stale() from public, anon, authenticated;
grant execute on function public.merch_expire_stale() to service_role;

-- ---------- RLS and grants ----------
-- Read: a live item (and its variants) is public. A student can read their own orders; an admin
-- reads every order. There is no insert/update/delete privilege on merch_orders for any browser
-- role, so the functions above are the only writer.

alter table public.merch_items enable row level security;
alter table public.merch_variants enable row level security;
alter table public.merch_orders enable row level security;

create policy merch_items_public_select on public.merch_items
  for select using (status = 'live' or (select public.is_admin()));
-- A closed item must still open for the student who already has an order on it, otherwise the
-- order page loses its payment instructions and pickup note the moment the admin closes the drop.
create policy merch_items_ordered_select on public.merch_items
  for select to authenticated
  using (exists (
    select 1 from public.merch_orders o
     where o.item_id = merch_items.id and o.user_id = (select auth.uid())
  ));
create policy merch_items_admin_insert on public.merch_items
  for insert with check ((select public.is_admin()));
create policy merch_items_admin_update on public.merch_items
  for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy merch_items_admin_delete on public.merch_items
  for delete using ((select public.is_admin()));

create policy merch_variants_public_select on public.merch_variants
  for select using (
    exists (select 1 from public.merch_items i where i.id = merch_variants.item_id and i.status = 'live')
    or (select public.is_admin())
  );
create policy merch_variants_admin_insert on public.merch_variants
  for insert with check ((select public.is_admin()));
create policy merch_variants_admin_update on public.merch_variants
  for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy merch_variants_admin_delete on public.merch_variants
  for delete using ((select public.is_admin()));

create policy merch_orders_select_own_or_admin on public.merch_orders
  for select using (user_id = (select auth.uid()) or (select public.is_admin()));

revoke all on public.merch_items, public.merch_variants, public.merch_orders from anon, authenticated;
grant select on public.merch_items, public.merch_variants to anon, authenticated;
grant insert, update, delete on public.merch_items, public.merch_variants to authenticated;
grant select on public.merch_orders to authenticated;

-- Two-factor enforcement, additive like the calendar's. Policies on the tables the admin writes
-- directly; the functions above check admin_mfa_ok() themselves.
do $$
declare t text;
begin
  foreach t in array array['merch_items', 'merch_variants'] loop
    execute format('create policy mfa_required_insert on public.%I as restrictive for insert with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_update on public.%I as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()))', t);
    execute format('create policy mfa_required_delete on public.%I as restrictive for delete using ((select public.admin_mfa_ok()))', t);
  end loop;
end $$;

-- ---------- The admin bell ----------
-- The seen table only accepts categories it knows, which is what stops a typo in a category key
-- becoming a row that can never be marked read. Widen it for the new source before the function
-- starts returning it.
alter table public.admin_inbox_seen drop constraint if exists admin_inbox_seen_category_check;
alter table public.admin_inbox_seen
  add constraint admin_inbox_seen_category_check check (category in
    ('submissions', 'messages', 'reports', 'feedback', 'responses', 'merch', 'reviews', 'errors', 'announcements'));

-- Re-declared from 20261031130000_inbox_and_analytics_rollup.sql with one added source: a receipt
-- waiting for confirmation. It is the only merch state that needs a human, and leaving it out of
-- the bell is how a paid student waits days for a confirmation nobody saw arrive.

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
    select 'merch'::text as category, o.id::text, 'Receipt awaiting confirmation',
           o.order_code || ' — ' || o.full_name || ' — ' || o.item_name,
           o.receipt_submitted_at
      from public.merch_orders o
     where o.status = 'receipt_submitted'
       and o.receipt_submitted_at > now() - interval '30 days'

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
    select 'merch', count(*)::int
      from public.merch_orders
     where status = 'receipt_submitted'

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

revoke execute on function public.admin_inbox() from public, anon;
grant execute on function public.admin_inbox() to authenticated;

-- ---------- Kill switch ----------
-- Seeded OFF. The merchant, exco and every admin can build and check the drop before the public
-- nav item, footer link and routes appear. feature_flags already grants select to anon.
insert into public.feature_flags (key, enabled) values ('merch', false)
on conflict (key) do nothing;

-- ---------- Storage ----------
-- Item photos are public, like every other marketing image on the site. Receipts are not: a bank
-- screenshot can carry a student's account details, so the bucket is private and only the owner's
-- folder is readable by the owner. An admin opens one through a five-minute signed link created by
-- the merch-receipt handler, using the service role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('merch-images', 'merch-images', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']),
  ('merch-receipts', 'merch-receipts', false, 5242880,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy merch_images_public_select on storage.objects
  for select using (bucket_id = 'merch-images');
create policy merch_images_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'merch-images' and (select public.is_admin()));
create policy merch_images_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'merch-images' and (select public.is_admin()))
  with check (bucket_id = 'merch-images' and (select public.is_admin()));
create policy merch_images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'merch-images' and (select public.is_admin()));

create policy merch_receipts_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'merch-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy merch_receipts_owner_select on storage.objects for select to authenticated
  using (
    bucket_id = 'merch-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- Replacing a receipt deletes the previous file, so the owner needs delete in their own folder.
create policy merch_receipts_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'merch-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------- Email templates ----------
-- Empty html, exactly like welcome/academic_reminder: an automatic email's words come from
-- api/_lib/merchEmails.js and only its design belongs in the Email Studio.

insert into public.email_templates (template_id, html)
values
  ('merch_booked', ''),
  ('merch_paid', ''),
  ('merch_receipt_rejected', ''),
  ('merch_ready', ''),
  ('merch_cancelled_or_expired', '')
on conflict (template_id) do nothing;

-- ---------- The expiry clock ----------
-- pg_cron expires the orders first, then asks the handler to email the students. The status must
-- not depend on the email route being up: a dropped request still leaves the stock released, and
-- the handler looks back two days so the next successful tick catches the missing message.

create or replace function public.run_merch_expire()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  secret text;
  ts bigint := extract(epoch from now())::bigint;
  sig text;
begin
  perform public.merch_expire_stale();

  select decrypted_secret into secret
    from vault.decrypted_secrets
   where name = 'webhook_shared_secret';
  if secret is null then return; end if;

  -- The table/key pair is 'merch'/'expire', which no other caller signs, so a captured email or
  -- calendar signature cannot be replayed here (webhookAuth.js signs over all three parts).
  sig := encode(extensions.hmac(ts::text || '.merch.expire', secret, 'sha256'), 'hex');
  perform net.http_post(
    url := 'https://www.nammeshub.com.ng/api/merch-expire',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-timestamp', ts::text,
      'x-webhook-signature', sig
    ),
    body := jsonb_build_object('table', 'merch', 'record', jsonb_build_object('id', 'expire'))
  );
end $$;

revoke execute on function public.run_merch_expire() from public, anon, authenticated;

-- Hourly at :13: a student has a whole week to pay, so the exact minute is irrelevant; missing the
-- top-of-hour spike every other schedule shares is the point. `cron.schedule` updates a job of the
-- same name, so a project that scheduled it by hand keeps this definition rather than a duplicate.
select cron.schedule('merch-expiry', '13 * * * *', $$select public.run_merch_expire()$$);
