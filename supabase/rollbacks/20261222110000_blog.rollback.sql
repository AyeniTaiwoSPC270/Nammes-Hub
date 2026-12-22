alter table public.spotlights drop column if exists related_post_id;
drop table if exists public.blog_posts cascade;
drop table if exists public.blog_writers cascade;
drop function if exists public.blog_posts_enforce_writer();
drop function if exists public.is_blog_writer();
drop function if exists public.invite_blog_writer(text);
drop function if exists public.list_blog_writers();
