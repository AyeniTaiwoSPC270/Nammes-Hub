alter table public.content_settings
  drop column if exists spotlight_look_id,
  drop column if exists blog_look_id,
  drop column if exists spotlight_on_home;
delete from public.content_looks where page in ('spotlight', 'blog');
alter table public.content_looks drop constraint if exists content_looks_page_check;
alter table public.content_looks add constraint content_looks_page_check check (page in ('events', 'news'));
