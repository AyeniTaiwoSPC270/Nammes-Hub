# Opportunity listings — design

Date: 2026-12-11
Status: implemented

## Goal

Give every opportunity its own shareable page, so a student can open a link, check eligibility and
apply — without turning a thin listing into a page full of empty headings.

## Decisions

| Question | Decision |
|---|---|
| Optional fields | Four nullable `text` columns: `description`, `eligibility`, `documents`, `image_url` |
| Flyer storage | The existing `ImageUploadField` and its `news-images` bucket; no new bucket |
| URL | The existing `opportunities.id` — `/opportunities/:id` |
| Deadline | Open through the whole deadline date, Lagos time; closed from the next day |
| List | Flyer cards, open listings only, soonest deadline first |
| Preview card | `api/_lib/opportunityCardRender.js`, title + organisation/type/deadline + logo |
| Preview image | The flyer itself when there is one, the generated card otherwise |
| Kill switch | `feature_flags.opportunities_share`, seeded **off** |
| Routing | One `/opportunities/(.+)` rewrite above the catch-all, handler on `api/system.js` |
| Search | Results link to the listing; closed listings are dropped from results |
| Email | The new-opportunity button opens the listing, labelled "View opportunity" |

## Data and admin

`supabase/migrations/20261211120000_opportunity_listings.sql` adds the four columns with
`add column if not exists` (all nullable, no defaults) and seeds the flag off.
`supabase/rollbacks/20261211120000_opportunity_listings.rollback.sql` reverses both.

`opportunitiesAdminConfig.js` marks every new field `optional: true`. The three textareas keep line
breaks on the page. `image_url` uses `type: 'image'` **without** a `widthField`: a flyer has no use
for the news width percentage, so `AdminResourceForm`/`adminFields` treat the width as optional and
`ImageUploadField` hides its resize handle when there is nowhere to write one.

## Deadlines

`api/_lib/opportunityDeadline.js` is pure and shared by the browser and the handlers. "Today" is
read from `Intl.DateTimeFormat` pinned to `Africa/Lagos`, never off the host clock — Vercel runs UTC
and would close a listing five hours early for part of every day. Day arithmetic goes through
`Date.UTC(year, month - 1, day)`, so no viewer's timezone can move a day, the same rule
`api/_lib/calendarDates.js` exists for.

Labels: `31 December 2026 · 20 days left`, `31 December 2026 · Closes today`, `Closed`.

## Pages

`/opportunities` renders open listings only as flyer cards (a green tile with the `work` glyph when
there is no flyer), with the readable deadline and a "Who can apply" line when filled. The title
links to the listing.

`/opportunities/:id` shows the flyer, type, title, organisation, deadline, Apply and Share. Each
optional section — About, Who can apply, Documents needed — is omitted entirely when empty and
rendered `whitespace-pre-line` when not. A closed listing shows a "Closed" badge and no Apply. An
unknown id renders an inline not-found state with a link back to the list, rather than redirecting:
a shared link that no longer resolves should say so.

Sharing reuses `src/lib/share.js`: the phone's share sheet where it exists, with WhatsApp and Copy
link shown when it does not (or when the sheet errors). The control is absent while
`opportunities_share` is off.

## Previews

`api/_lib/handlers/opportunityPreview.js` follows `newsPreview.js`:

- browser (`looksLikeBrowser`) → the built `dist/index.html`, `max-age=0, must-revalidate`
- crawler → `renderPage()` with the title, `org · type · Closes <date>`, and
  `/opportunities/<id>` as canonical
- `og:image` is the flyer URL when set, otherwise `/api/opportunity-image?key=<id>`, which draws
  `renderOpportunityCard` — flyer behind a scrim when the fetch succeeds, Hub gradient + wordmark
  when it does not
- unknown id or flag off → the app shell, so the SPA decides

`vercel.json` gains `/api/opportunity-image` and `/opportunities/(.+)`, the latter **above** the
catch-all. The `(.+)` is deliberate: `/opportunities` itself must still reach the list page through
the SPA. Both handlers are entries on `api/system.js`, not new functions — the twelve-slot budget.

## Email and search

`api/webhook-new-content.js` sends every opportunity email to the listing with the button
"View opportunity". The admin-authored apply link stays on the page rather than in the email.

`api/_lib/publicSearch.js` links opportunities to `opportunityPath(id)` and drops any whose deadline
has passed, using the same Lagos-time rule as the list page.

## Verification limits

Tests, lint and build are local. A real WhatsApp unfurl needs a deployed URL, a never-before-shared
link and time for its cache; the phone share sheet and the browser path through the rewrite need a
browser and a deployment. None of those were observed here.
