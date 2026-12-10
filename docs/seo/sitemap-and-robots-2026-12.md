# Discoverability — robots, sitemap, and what is still missing (plan 7.3)

## What landed

| Piece | Where | Notes |
|---|---|---|
| `robots.txt` | `public/robots.txt` | Allows the site, disallows `/admin`, `/api/`, `/play` and `?state=` (a quiz token), and points at the sitemap |
| Sitemap generator | `scripts/generate-sitemap.mjs` | 10 static pages + news (`slug ?? id`), events (`id`), outlines (`level/semester/code`) |
| Tests | `scripts/generate-sitemap.test.js` | 7 tests: canonical host, duplicate paths, date-only `lastmod`, XML escaping, the 5,000 ceiling, slug/id fallback, and one failing table not hiding the site |
| Wiring | `npm run sitemap`, and `npm run build` runs it first | |

## Why the generator is in the build

A sitemap committed to the repo would go stale the day after the next article. Running it at the start of `npm run build`
means Vercel generates it from the database on every deploy, which is the only version that is ever true.

It is deliberately harmless where the credentials are missing or fake: a local build without `.env`, and CI, which sets
`VITE_SUPABASE_URL=https://example.supabase.co`. Both print one line and build anyway. A source table that errors is
skipped rather than fatal — one renamed table must not remove the whole site from the index.

It uses the **anon key**, never the service role: every table it reads is anon-readable, so the script cannot list a row a
visitor could not already fetch. `public/sitemap.xml` is git-ignored for the same reason — it is generated content.

## Not done (and why it is not a small gap)

- **Per-route titles, descriptions and canonical tags (Task 3).** Needs a `useDocumentMeta` hook applied to ~11 routes;
  done halfway it would leave some pages with a stale canonical, which is worse than none. There is one place to start:
  news and event detail pages, which are the pages Search Console will actually rank.
- **JSON-LD (Task 4).** `Organization`/`WebSite` on home, `NewsArticle` on a story, `Event` on an event. Each needs its
  page's real field names, and the plan requires validating with Google's Rich Results Test — which needs a deployed URL,
  so it cannot be claimed here.
- **Search Console (Task 5).** Owner step: verify `nammeshub.com.ng`, submit the sitemap, request indexing.

## Verification

`npm test` passes for the generator (7 tests), `npm run lint` exit 0, `npm run build` runs the generator and then builds.

**Not verified:** no sitemap has been generated against a real database, and `robots.txt` has not been fetched from a
deployment. Both need the Supabase credentials — the same ones the app already has in Vercel.
