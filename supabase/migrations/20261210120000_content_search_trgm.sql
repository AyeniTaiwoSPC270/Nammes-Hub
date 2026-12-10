-- Trigram indexes for the public ⌘K palette (api/_lib/handlers/search.js).
--
-- The handler matches with `ilike '%term%'`, which no btree index can serve: without these, every
-- keystroke after the second is a sequential scan of five tables. pg_trgm is the extension that makes
-- a leading-wildcard match indexable, and these are the exact columns the sources search.
--
-- Additive and reversible: the rollback drops the six indexes and keeps the extension, because a
-- later plan may rely on it being present.

create extension if not exists pg_trgm;

create index if not exists outlines_title_trgm on public.outlines using gin (title gin_trgm_ops);
create index if not exists outlines_code_trgm on public.outlines using gin (code gin_trgm_ops);
create index if not exists news_title_trgm on public.news using gin (title gin_trgm_ops);
create index if not exists opportunities_title_trgm on public.opportunities using gin (title gin_trgm_ops);
create index if not exists resources_title_trgm on public.resources using gin (title gin_trgm_ops);
create index if not exists events_title_trgm on public.events using gin (title gin_trgm_ops);
