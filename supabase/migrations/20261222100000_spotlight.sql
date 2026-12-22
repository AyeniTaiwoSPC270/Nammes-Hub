-- Spotlight: profiles of people in the department. Spec: docs/superpowers/specs/2026-12-22-spotlight-blog-design.md

create table public.spotlights (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  kind text not null default 'student' check (kind in ('student', 'alumni', 'staff', 'team')),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  headline text not null default '' check (char_length(headline) <= 160),
  level_or_year text not null default '' check (char_length(level_or_year) <= 40),
  photo_url text not null default '',
  bio text not null default '' check (char_length(bio) <= 600),
  story text not null default '' check (char_length(story) <= 20000),
  qa jsonb not null default '[]'::jsonb check (jsonb_typeof(qa) = 'array' and pg_column_size(qa) <= 24000),
  achievements text[] not null default '{}' check (cardinality(achievements) <= 12),
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object' and pg_column_size(links) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  email_followers boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index spotlights_published_idx on public.spotlights (published_at desc) where status = 'published';

-- The publish time is the database's, set once, so re-saving a live profile does not move it to the top.
create or replace function public.stamp_published_at()
returns trigger
language plpgsql
as $$
begin
  if NEW.status = 'published' and NEW.published_at is null then
    NEW.published_at := now();
  end if;
  return NEW;
end $$;

create trigger spotlights_stamp_published before insert or update on public.spotlights
  for each row execute function public.stamp_published_at();

alter table public.spotlights enable row level security;
revoke all on public.spotlights from anon, authenticated;
grant select on public.spotlights to anon;
grant select, insert, update, delete on public.spotlights to authenticated;
grant select, insert, update, delete on public.spotlights to service_role;

create policy spotlights_select on public.spotlights for select
  using (status = 'published' or (select public.is_admin()));
create policy spotlights_admin_write on public.spotlights for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy mfa_required_insert on public.spotlights as restrictive for insert to authenticated
  with check ((select public.admin_mfa_ok()));
create policy mfa_required_update on public.spotlights as restrictive for update to authenticated
  using ((select public.admin_mfa_ok()));
create policy mfa_required_delete on public.spotlights as restrictive for delete to authenticated
  using ((select public.admin_mfa_ok()));

create trigger spotlights_audit_del after delete on public.spotlights
  for each row execute function public.log_change();

-- ---------- Pictures ----------
-- One bucket for both features. An admin writes anywhere; a signed-in member writes only under "<user-id>/",
-- which is what a self-submission photo and an invited writer's pictures need.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-images', 'story-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy story_images_public_select on storage.objects
  for select using (bucket_id = 'story-images');
create policy story_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'story-images'
    and ((select public.is_admin()) or (storage.foldername(name))[1] = auth.uid()::text)
  );
create policy story_images_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'story-images' and (select public.is_admin()))
  with check (bucket_id = 'story-images' and (select public.is_admin()));
create policy story_images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'story-images' and (select public.is_admin()));

-- Seeded off: the public pages, links, home block and emails stay hidden until the owner switches them on.
insert into public.feature_flags (key, enabled) values ('spotlight', false), ('blog', false)
on conflict (key) do nothing;

insert into public.page_banners (page_key, title, subtitle) values
  ('spotlight', 'Spotlight', 'People in our family doing wonderful things.'),
  ('blog', 'Blog', 'Stories, advice and reflections from the department.')
on conflict (page_key) do nothing;
