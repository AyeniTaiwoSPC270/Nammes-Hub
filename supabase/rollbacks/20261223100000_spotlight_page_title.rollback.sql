-- Rollback for 20261223100000_spotlight_page_title.sql. Revert the app first: it selects this column.
alter table public.spotlights drop column if exists page_title;
