-- Reverses 20261211120000_opportunity_listings.sql. The columns carry no defaults and nothing
-- constrains them, so dropping them cannot fail on existing rows.
alter table public.opportunities
  drop column if exists description,
  drop column if exists eligibility,
  drop column if exists documents,
  drop column if exists image_url;

delete from public.feature_flags where key = 'opportunities_share';
