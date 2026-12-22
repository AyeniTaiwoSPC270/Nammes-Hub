-- Nominations, cheers, comments, email follows and the publish alert, shared by Spotlight and Blog.

-- ---------- Nominations and self-submissions (never public) ----------
create table public.spotlight_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null default 'nomination' check (type in ('nomination', 'self')),
  kind text not null default 'student' check (kind in ('student', 'alumni', 'staff', 'team')),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  headline text not null default '' check (char_length(headline) <= 160),
  level_or_year text not null default '' check (char_length(level_or_year) <= 40),
  message text not null check (char_length(btrim(message)) between 30 and 4000),
  photo_url text not null default '',
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object' and pg_column_size(links) <= 2000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

create or replace function public.spotlight_submissions_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  NEW.status := 'pending';
  if (select count(*) from public.spotlight_submissions
      where user_id = NEW.user_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can send three suggestions a day. Try again tomorrow.';
  end if;
  return NEW;
end $$;
create trigger spotlight_submissions_limit before insert on public.spotlight_submissions
  for each row execute function public.spotlight_submissions_limit();

alter table public.spotlight_submissions enable row level security;
revoke all on public.spotlight_submissions from anon, authenticated;
grant select, insert, delete on public.spotlight_submissions to authenticated;
grant update (status) on public.spotlight_submissions to authenticated;

create policy submissions_select on public.spotlight_submissions for select to authenticated
  using (user_id = auth.uid() or (select public.is_admin()));
create policy submissions_insert on public.spotlight_submissions for insert to authenticated
  with check (user_id = auth.uid());
create policy submissions_admin_update on public.spotlight_submissions for update to authenticated
  using ((select public.is_admin()) and (select public.admin_mfa_ok()))
  with check ((select public.is_admin()));
create policy submissions_admin_delete on public.spotlight_submissions for delete to authenticated
  using ((select public.is_admin()) and (select public.admin_mfa_ok()));

-- ---------- Comments ----------
create table public.story_comments (
  id uuid primary key default gen_random_uuid(),
  spotlight_id uuid references public.spotlights (id) on delete cascade,
  post_id uuid references public.blog_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(spotlight_id, post_id) = 1)
);
create index story_comments_spotlight_idx on public.story_comments (spotlight_id, created_at desc);
create index story_comments_post_idx on public.story_comments (post_id, created_at desc);
create index story_comments_user_idx on public.story_comments (user_id, created_at desc);

-- Comments show at once, so the brake is here rather than in the browser.
create or replace function public.story_comments_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  NEW.hidden := false;
  if (select count(*) from public.story_comments
      where user_id = NEW.user_id and created_at > now() - interval '10 minutes') >= 5 then
    raise exception 'You are commenting very quickly. Wait a few minutes.';
  end if;
  return NEW;
end $$;
create trigger story_comments_limit before insert on public.story_comments
  for each row execute function public.story_comments_limit();

alter table public.story_comments enable row level security;
revoke all on public.story_comments from anon, authenticated;
grant insert, delete, select on public.story_comments to authenticated;
grant update (hidden) on public.story_comments to authenticated;

create policy story_comments_select on public.story_comments for select to authenticated
  using (user_id = auth.uid() or (select public.is_admin()));
create policy story_comments_insert on public.story_comments for insert to authenticated
  with check (
    user_id = auth.uid()
    and (
      exists (select 1 from public.spotlights s where s.id = spotlight_id and s.status = 'published')
      or exists (select 1 from public.blog_posts p where p.id = post_id and p.status = 'published')
    )
  );
create policy story_comments_delete on public.story_comments for delete to authenticated
  using (user_id = auth.uid() or ((select public.is_admin()) and (select public.admin_mfa_ok())));
create policy story_comments_admin_update on public.story_comments for update to authenticated
  using ((select public.is_admin()) and (select public.admin_mfa_ok()))
  with check ((select public.is_admin()));
create trigger story_comments_audit_del after delete on public.story_comments
  for each row execute function public.log_change();

-- The one reader: it resolves the author's name (profiles is own-row-only) and never returns a user id.
create or replace function public.story_comment_list(p_type text, p_id uuid)
returns table (id uuid, body text, created_at timestamptz, hidden boolean, author_name text, mine boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.body, c.created_at, c.hidden,
         coalesce(nullif(btrim(p.full_name), ''), 'Member'),
         coalesce(auth.uid() = c.user_id, false)
  from public.story_comments c
  left join public.profiles p on p.user_id = c.user_id
  where (case when p_type = 'spotlight' then c.spotlight_id else c.post_id end) = p_id
    and (not c.hidden or auth.uid() = c.user_id or public.is_admin())
  order by c.created_at desc
  limit 200
$$;
revoke execute on function public.story_comment_list(text, uuid) from public;
grant execute on function public.story_comment_list(text, uuid) to anon, authenticated;

-- ---------- Cheers ----------
create table public.story_cheers (
  id uuid primary key default gen_random_uuid(),
  spotlight_id uuid references public.spotlights (id) on delete cascade,
  post_id uuid references public.blog_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(spotlight_id, post_id) = 1),
  unique (spotlight_id, user_id),
  unique (post_id, user_id)
);
alter table public.story_cheers enable row level security;
revoke all on public.story_cheers from anon, authenticated;
grant select, insert, delete on public.story_cheers to authenticated;
create policy story_cheers_own on public.story_cheers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.story_cheer_count(p_type text, p_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from public.story_cheers
  where (case when p_type = 'spotlight' then spotlight_id else post_id end) = p_id
$$;
revoke execute on function public.story_cheer_count(text, uuid) from public;
grant execute on function public.story_cheer_count(text, uuid) to anon, authenticated;

-- ---------- Email follows ----------
create table public.story_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel text not null check (channel in ('spotlight', 'blog')),
  token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  unique (user_id, channel)
);
alter table public.story_follows enable row level security;
revoke all on public.story_follows from anon, authenticated;
grant select, insert, delete on public.story_follows to authenticated;
create policy story_follows_own on public.story_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The link in an email works without signing in.
create or replace function public.story_unsubscribe(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.story_follows where token = p_token;
  return found;
end $$;
revoke execute on function public.story_unsubscribe(uuid) from public;
grant execute on function public.story_unsubscribe(uuid) to anon, authenticated;

create or replace function public.story_follower_emails(p_channel text)
returns table (email text, token uuid)
language sql
stable
security definer
set search_path = public
as $$
  select u.email::text, f.token
  from public.story_follows f
  join auth.users u on u.id = f.user_id
  left join public.profiles p on p.user_id = f.user_id
  where f.channel = p_channel and u.email is not null and not coalesce(p.is_disabled, false)
$$;
revoke execute on function public.story_follower_emails(text) from public, anon, authenticated;
grant execute on function public.story_follower_emails(text) to service_role;

-- ---------- Publish alert ----------
-- Publishing is often an update (draft to published), so this watches the change, not the insert. The
-- handler re-reads the row, and the outbox dedupe key makes an archive-and-republish send nothing twice.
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

create trigger spotlights_notify after insert or update of status on public.spotlights
  for each row execute function public.notify_story_published();
create trigger blog_posts_notify after insert or update of status on public.blog_posts
  for each row execute function public.notify_story_published();
