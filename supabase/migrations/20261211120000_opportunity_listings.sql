-- Every opportunity gets a shareable listing page. The four fields are optional because an
-- opportunity often arrives as little more than a title, an organisation, a deadline and a link, and
-- an admin should not have to invent filler to publish one. Null rather than a default, so "not
-- filled" survives a round trip through the admin form and the page can keep its headings absent.
alter table public.opportunities
  add column if not exists description text,
  add column if not exists eligibility text,
  add column if not exists documents text,
  add column if not exists image_url text;

-- The same kill switch shape as `news_share`: a preview is server-rendered from a public URL, and an
-- owner has to be able to stop it without a deploy if a link starts previewing something wrong.
-- Seeded off so the migration cannot change what a crawler sees until somebody decides it should.
insert into public.feature_flags (key, enabled) values ('opportunities_share', false)
on conflict (key) do nothing;
