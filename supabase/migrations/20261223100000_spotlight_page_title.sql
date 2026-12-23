-- An admin's own wording for the big title on a profile. Blank means the default greeting is used.
alter table public.spotlights
  add column page_title text not null default '' check (char_length(page_title) <= 80);
