-- The Design Studio learns two more pages. Same tables and policies as Events and News (20261015100000).
alter table public.content_looks drop constraint if exists content_looks_page_check;
alter table public.content_looks
  add constraint content_looks_page_check check (page in ('events', 'news', 'spotlight', 'blog'));

alter table public.content_settings
  add column if not exists spotlight_look_id text references public.content_looks(id) on delete set null,
  add column if not exists blog_look_id text references public.content_looks(id) on delete set null,
  add column if not exists spotlight_on_home boolean not null default false;

grant update (spotlight_look_id, blog_look_id, spotlight_on_home) on public.content_settings to authenticated;
