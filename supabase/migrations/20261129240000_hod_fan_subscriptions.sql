-- HOD Games: email alerts for a ballot opening and a prediction round settling.
--
-- The vote and the prediction league are anonymous by design (a hashed device token), so there is no address
-- to mail. An alert therefore needs an opt-in: a fan leaves an email on the hub and chooses whether to hear
-- about votes, predictions or both. Nothing else in HOD Games reads this table.
--
-- Two rows of plumbing, both copied from the calendar reminder rather than generalised: the signed function
-- pg_cron calls, and the `hod_fan` template row so the mail's look is designable in the existing email studio.
-- The schedule itself is left commented, exactly as 20261009120000_calendar_reminders.sql does, because a tick
-- against a rewrite that is not deployed yet is a 404 nobody chose.

create table public.hod_fan_subscriptions (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.hod_editions (id) on delete cascade,
  email text not null check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(email) <= 120),
  potm boolean not null default true,
  predictions boolean not null default true,
  -- The only thing an unsubscribe link carries. A uuid rather than a signed blob: it is opaque, and it cannot
  -- be edited into another subscriber's row because the function matches on equality.
  token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (edition_id, email),
  unique (token)
);

comment on table public.hod_fan_subscriptions is
  'Opt-in email alerts for HOD Games. Service-role only: the subscribe endpoint writes it, and no public read exists.';

alter table public.hod_fan_subscriptions enable row level security;
revoke all on public.hod_fan_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.hod_fan_subscriptions to service_role;

-- Turning both switches off rather than deleting the row: a re-subscribe is then one update, and the dedupe
-- keys in email_outbox keep a disabled address from being mailed in the meantime.
create or replace function public.hod_unsubscribe(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.hod_fan_subscriptions
  set potm = false, predictions = false
  where token = p_token;
  return found;
end $$;

revoke execute on function public.hod_unsubscribe(uuid) from public;
grant execute on function public.hod_unsubscribe(uuid) to anon, authenticated;

insert into public.email_templates (template_id, html)
values ('hod_fan', '')
on conflict (template_id) do nothing;

-- A signed call to the notify route. The table/key pair is 'hod_fan_subscriptions'/'notify', which no other
-- caller signs, so a calendar or email_outbox signature cannot be replayed here (webhookAuth.js signs over
-- these three parts only).
create or replace function public.run_hod_notify()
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
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  if secret is null then return; end if;
  sig := encode(extensions.hmac(ts::text || '.hod_fan_subscriptions.notify', secret, 'sha256'), 'hex');
  perform net.http_post(
    url := 'https://www.nammeshub.com.ng/api/hod-notify',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-timestamp', ts::text,
      'x-webhook-signature', sig
    ),
    body := jsonb_build_object('table', 'hod_fan_subscriptions', 'record', jsonb_build_object('id', 'notify'))
  );
end $$;

revoke execute on function public.run_hod_notify() from public, anon, authenticated;

-- Switch the schedule on after the route is deployed:
--   select cron.schedule('hod-notify', '*/15 * * * *', 'select public.run_hod_notify()');
--
-- Every fifteen minutes: a ballot's opening is worth a prompt mail, and the dedupe key makes the extra ticks
-- free. A settled match is caught on the next tick after the desk saves it.
