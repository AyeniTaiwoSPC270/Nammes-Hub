-- HOD Games: a photo gallery per fixture, instead of one album link.
--
-- `hod_matches.photo_url` was a link to somebody else's Drive folder: a visitor left the site to see the
-- photos, and the organiser had to keep a folder's permissions right. The events module already solved
-- this with a many-photo table and an upload screen, so a match gets the same shape and the link stays as
-- a fallback for editions that already have one.
--
-- The files go in the existing `event-gallery` bucket under `hod/<matchId>/`. A second bucket would need a
-- second set of storage policies, and there is nothing about these files that the events bucket cannot hold.

create table public.hod_match_photos (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  image_url text not null check (image_url ~ '^https://'),
  caption text check (caption is null or char_length(caption) <= 120),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);

create index hod_match_photos_match_idx on public.hod_match_photos (match_id, sort, created_at);

comment on table public.hod_match_photos is
  'Photos of one fixture. Uploaded from the Desk; the events gallery bucket holds the files under hod/<matchId>/.';

alter table public.hod_match_photos enable row level security;

create policy hod_match_photos_public_select on public.hod_match_photos for select using (true);
create policy hod_match_photos_admin_insert on public.hod_match_photos for insert with check ((select public.is_admin()));
create policy hod_match_photos_admin_update on public.hod_match_photos for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_match_photos_admin_delete on public.hod_match_photos for delete using ((select public.is_admin()));

-- Both roles are revoked: `alter default privileges` does not cover authenticated, and a table that
-- inherits `grant all` hands out TRUNCATE, which RLS does not police. Same note as 20261129120000.
revoke all on public.hod_match_photos from anon, authenticated;

grant select on public.hod_match_photos to anon;
grant select, insert, update, delete on public.hod_match_photos to authenticated;

-- Additive and restrictive, exactly as the other HOD tables do it.
create policy mfa_required_insert on public.hod_match_photos as restrictive for insert with check ((select public.admin_mfa_ok()));
create policy mfa_required_update on public.hod_match_photos as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()));
create policy mfa_required_delete on public.hod_match_photos as restrictive for delete using ((select public.admin_mfa_ok()));

-- Deleting a fixture takes its photos with it; the gallery rows are not otherwise audited, because one
-- audit row per upload at a live venue is noise rather than a trail.
create trigger hod_match_photos_audit_del after delete on public.hod_match_photos
  for each row execute function public.log_change();
