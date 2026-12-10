-- Reverses 20261210120000_content_search_trgm.sql.
-- The extension stays: it is optional to the rest of the schema but cheap to keep, and dropping it
-- would cascade any index another plan added on it.

drop index if exists public.outlines_title_trgm;
drop index if exists public.outlines_code_trgm;
drop index if exists public.news_title_trgm;
drop index if exists public.opportunities_title_trgm;
drop index if exists public.resources_title_trgm;
drop index if exists public.events_title_trgm;
