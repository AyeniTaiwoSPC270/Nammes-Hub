-- Owner switches for the automatic emails to blog and spotlight followers, alongside the news, event and
-- opportunity ones (20261114100000_content_email_controls.sql). The per-post `email_followers` box still applies.
insert into public.feature_flags (key, enabled) values
  ('email_blog_posts', true),
  ('email_spotlights', true)
on conflict (key) do nothing;

create or replace function public.notify_story_published()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  secret text;
  ts bigint := extract(epoch from now())::bigint;
  story_table text := TG_TABLE_NAME;
  sig text;
begin
  if NEW.status <> 'published' or not NEW.email_followers then return NEW; end if;
  if TG_OP = 'UPDATE' and OLD.status = 'published' then return NEW; end if;
  if not coalesce((select enabled from public.feature_flags
                   where key = case story_table when 'spotlights' then 'spotlight' else 'blog' end), false) then
    return NEW;
  end if;
  -- The owner's email pause (Admin > System > Switches). A missing row reads as on.
  if not coalesce((select enabled from public.feature_flags where key = 'email_' || story_table), true) then
    return NEW;
  end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'webhook_shared_secret';
  if secret is null then return NEW; end if;
  sig := encode(extensions.hmac(ts::text || '.' || story_table || '.' || NEW.id::text, secret, 'sha256'), 'hex');
  perform net.http_post(
    url := 'https://www.nammeshub.com.ng/api/story-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-timestamp', ts::text, 'x-webhook-signature', sig),
    body := jsonb_build_object('table', story_table, 'id', NEW.id)
  );
  return NEW;
end $$;
