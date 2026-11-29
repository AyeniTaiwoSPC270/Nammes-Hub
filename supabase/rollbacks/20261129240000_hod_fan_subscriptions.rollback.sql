-- Alerts off. Subscribers are kept, switched off, so a re-subscribe is one update.

drop function if exists public.run_hod_notify();
drop function if exists public.hod_unsubscribe(uuid);
drop table if exists public.hod_fan_subscriptions;
delete from public.email_templates where template_id = 'hod_fan';
