-- Blog: admins publish; invited writers draft and send posts for approval.

create table public.blog_writers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  invited_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.blog_writers enable row level security;
revoke all on public.blog_writers from anon, authenticated;
grant select, insert, delete on public.blog_writers to authenticated;

create policy blog_writers_select on public.blog_writers for select to authenticated
  using (user_id = auth.uid() or (select public.is_admin()));
create policy blog_writers_admin_insert on public.blog_writers for insert to authenticated
  with check ((select public.is_admin()) and (select public.admin_mfa_ok()));
create policy blog_writers_admin_delete on public.blog_writers for delete to authenticated
  using ((select public.is_admin()) and (select public.admin_mfa_ok()));

create or replace function public.is_blog_writer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.blog_writers where user_id = auth.uid())
$$;
revoke execute on function public.is_blog_writer() from public;
grant execute on function public.is_blog_writer() to authenticated;

-- Invite by email: auth.users is not readable from the browser.
create or replace function public.invite_blog_writer(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid;
begin
  if not (public.is_admin() and public.admin_mfa_ok()) then
    raise exception 'Admins only.';
  end if;
  select id into target from auth.users where lower(email) = lower(btrim(p_email));
  if target is null then
    raise exception 'No account uses that email. Ask them to sign up first.';
  end if;
  insert into public.blog_writers (user_id, invited_by) values (target, auth.uid())
  on conflict (user_id) do nothing;
end $$;
revoke execute on function public.invite_blog_writer(text) from public, anon;
grant execute on function public.invite_blog_writer(text) to authenticated;

create or replace function public.list_blog_writers()
returns table (user_id uuid, email text, full_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select w.user_id, u.email::text, p.full_name, w.created_at
  from public.blog_writers w
  join auth.users u on u.id = w.user_id
  left join public.profiles p on p.user_id = w.user_id
  where public.is_admin()
  order by w.created_at
$$;
revoke execute on function public.list_blog_writers() from public, anon;
grant execute on function public.list_blog_writers() to authenticated;

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 300),
  cover_url text not null default '',
  body text not null default '' check (char_length(body) <= 40000),
  tags text[] not null default '{}' check (cardinality(tags) <= 5),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '' check (char_length(author_name) <= 100),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'published', 'rejected', 'archived')),
  reject_reason text not null default '' check (char_length(reject_reason) <= 500),
  published_at timestamptz,
  email_followers boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blog_posts_published_idx on public.blog_posts (published_at desc) where status = 'published';
create index blog_posts_author_idx on public.blog_posts (author_id);

create trigger blog_posts_stamp_published before insert or update on public.blog_posts
  for each row execute function public.stamp_published_at();

-- The rule that matters, kept in the database: only an admin can publish, archive or reject. A writer moves
-- their own post between draft, rejected and submitted, and nothing else.
create or replace function public.blog_posts_enforce_writer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  NEW.updated_at := now();
  -- No JWT (service role, migrations) and admins are not writers.
  if auth.uid() is null or public.is_admin() then
    return NEW;
  end if;
  if NEW.status not in ('draft', 'submitted') then
    raise exception 'Only an admin can publish a post.';
  end if;
  if TG_OP = 'UPDATE' then
    if OLD.status not in ('draft', 'rejected') then
      raise exception 'This post is with the admins and can no longer be edited.';
    end if;
    NEW.author_id := OLD.author_id;
    NEW.published_at := OLD.published_at;
    NEW.slug := OLD.slug;
  else
    NEW.author_id := auth.uid();
    NEW.published_at := null;
  end if;
  NEW.reject_reason := '';
  return NEW;
end $$;

create trigger blog_posts_writer_rules before insert or update on public.blog_posts
  for each row execute function public.blog_posts_enforce_writer();

alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from anon, authenticated;
grant select on public.blog_posts to anon;
grant select, insert, update, delete on public.blog_posts to authenticated;
grant select, insert, update, delete on public.blog_posts to service_role;

create policy blog_posts_select on public.blog_posts for select
  using (status = 'published' or author_id = auth.uid() or (select public.is_admin()));
create policy blog_posts_insert on public.blog_posts for insert to authenticated
  with check ((select public.is_admin()) or ((select public.is_blog_writer()) and author_id = auth.uid()));
create policy blog_posts_update on public.blog_posts for update to authenticated
  using ((select public.is_admin()) or ((select public.is_blog_writer()) and author_id = auth.uid()))
  with check ((select public.is_admin()) or ((select public.is_blog_writer()) and author_id = auth.uid()));
create policy blog_posts_delete on public.blog_posts for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_blog_writer()) and author_id = auth.uid() and status in ('draft', 'rejected'))
  );
-- MFA applies to what an admin does; a writer editing their own post has no second factor to offer.
create policy mfa_required_insert on public.blog_posts as restrictive for insert to authenticated
  with check (not (select public.is_admin()) or (select public.admin_mfa_ok()));
create policy mfa_required_update on public.blog_posts as restrictive for update to authenticated
  using (not (select public.is_admin()) or (select public.admin_mfa_ok()));
create policy mfa_required_delete on public.blog_posts as restrictive for delete to authenticated
  using (not (select public.is_admin()) or (select public.admin_mfa_ok()));

create trigger blog_posts_audit_del after delete on public.blog_posts
  for each row execute function public.log_change();

alter table public.spotlights
  add column related_post_id uuid references public.blog_posts (id) on delete set null;
