drop table if exists public.spotlights cascade;
drop function if exists public.stamp_published_at() cascade;
drop policy if exists story_images_public_select on storage.objects;
drop policy if exists story_images_insert on storage.objects;
drop policy if exists story_images_admin_update on storage.objects;
drop policy if exists story_images_admin_delete on storage.objects;
delete from public.feature_flags where key in ('spotlight', 'blog');
delete from public.page_banners where page_key in ('spotlight', 'blog');
-- The story-images bucket is left in place: deleting a bucket row does not remove its files.
