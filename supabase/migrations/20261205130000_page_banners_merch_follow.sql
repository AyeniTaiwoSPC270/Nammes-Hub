-- /follow already reads a banner row that was never seeded or listed in AdminPageBanners, so its copy was
-- the JSX fallback and could not be edited. /merch now renders PageBanner rather than its own intro block,
-- so it needs a row too. The editor saves with `update ... where page_key = ...`, which matches zero rows
-- without one (same reason as 20261008120000_page_banners_awards_quizzes_forms.sql:1-4).
insert into public.page_banners (page_key, title, subtitle) values
  ('follow', 'Follow NAMMES', 'Every social, the newsletter and the Hub itself — one tap from here.'),
  ('merch', 'Department merch', 'Book an item here, pay by bank transfer to the NAMMES account, and upload your receipt. Your order is confirmed once an admin checks the payment. Pickup only.')
on conflict (page_key) do nothing;
