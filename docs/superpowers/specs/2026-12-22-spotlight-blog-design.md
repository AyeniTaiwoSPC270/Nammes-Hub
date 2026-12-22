# Spotlight and Blog

Celebrate people in the department (`/spotlight`) and publish longer writing (`/blog`).

**Status:** implemented (all four phases); migrations not yet applied

---

## 1. Scope

Two pages, not one: a spotlight is a person's profile with structured fields, a blog post is an article.
A spotlight may link to one related blog post. News stays as it is (announcements); Blog is for
stories, advice and reflections.

| Who | What they can do |
|---|---|
| Visitor | Read, share |
| Signed-in user | Cheer, comment, follow by email, nominate, submit their own story |
| Invited writer | Draft blog posts and send them for approval |
| Admin | Everything: write, approve, publish, moderate, invite writers |

## 2. Decisions

| Topic | Decision |
|---|---|
| Who is featured | Current students, alumni, lecturers/staff, student teams |
| Sources | Admin picks, public nominations, self-submissions |
| Profile | Photo, bio, story or Q&A, achievements, social links |
| Rhythm | Publish any time, newest first |
| Consent step | None |
| Blog authors | Admins publish; invited writers draft and admins approve |
| Blog content | Formatted text, inline images, YouTube embeds |
| Comments | Signed-in, visible at once, admins can hide or delete |
| Emails | Only people who opted in |
| Admin access | Any admin; no new role |
| Delivery | In phases |

## 3. Phases

Each phase is shippable alone, behind a `feature_flags` key seeded **off** (`spotlight`, `blog`), which
hides the nav item, footer link, route, home block and emails.

1. **Spotlight.** Admin → Spotlight, `/spotlight`, `/spotlight/:slug`, home block, share card and link preview.
2. **Blog.** `/blog`, `/blog/:slug`, editor, invited writers and their approval queue, link preview.
3. **Community.** Nominations, self-submissions, cheers, comments, email follows.
4. **Later.** Archive (year, level, category), award winners pre-filling a draft, a design studio tab.

## 4. Data

Every table has RLS, and admin writes also require `admin_mfa_ok()` (ADR 0001, 0003).

**Phase 1**

`spotlights`: `id`, `slug` (unique), `kind` (`student|alumni|staff|team`), `name`, `headline`,
`level_or_year`, `photo_url`, `bio`, `story` (rich text), `qa` jsonb (capped list of question/answer),
`achievements` text[], `links` jsonb (https only), `status` (`draft|published|archived`),
`published_at`, `created_by`, `email_followers` boolean.

Public reads `published` rows only. Photos go in a `spotlight-images` bucket (public read, admin write).

**Phase 2**

- `blog_writers` (`user_id`, `invited_by`).
- `blog_posts`: `id`, `slug`, `title`, `summary`, `cover_url`, `body`, `tags` text[], `author_id`,
  `author_name`, `status` (`draft|submitted|published|rejected|archived`), `reject_reason`, `published_at`.
  A writer may edit only their own `draft` or `rejected` rows and move them to `submitted`. Only an admin
  can set `published`, enforced by a transition trigger, not by the UI.
- `spotlights.related_post_id`.

**Phase 3**

- `spotlight_submissions`: nominations and self-submissions (`pending|accepted|declined`). Never public.
  Accepting one copies it into a draft `spotlights` row.
- `story_comments`: nullable `spotlight_id` / `post_id` with a check that exactly one is set, `body`
  (1–500), `hidden`. Modelled on `hod_comments`, including the security-definer reader for author names,
  plus a per-user rate limit in the database.
- `story_cheers`: one per user per item.
- `story_follows`: `user_id`, `channel` (`spotlight|blog`).

## 5. Rich text

Extend `src/lib/richText.js` instead of adding an HTML editor. It already renders headings, bold, links,
lists and quotes safely. Add two directives, used by blog and spotlight bodies:

- `[photo]https://…[/photo]`: accepted only from this project's storage buckets.
- `[youtube]…[/youtube]`: rendered as the existing click-to-load facade. YouTube only, because
  `vercel.json`'s CSP allows no other video frame.

`richTextPlain` must strip both, and News and Events must render exactly as before (tests).

## 6. Code layout

- `src/features/spotlight/{pages,components,lib}`, `src/features/blog/{pages,components,lib}`;
  admin screens in `src/features/admin`.
- `src/data/spotlights.js`, `src/data/blog.js`.
- `api/_lib/spotlightRules.js`, `blogRules.js`: pure validation shared by browser and server.
- Server work is added to the `ACTIONS` map in `api/system.js` (no new Vercel function).
- Crawler rewrites for `/spotlight/(.*)` and `/blog/(.*)` follow `news-preview`; the card renderer
  follows `newsCardRender.js`.

## 7. Emails (phase 3)

Queued in `email_outbox` by a handler that re-reads the row and only sends if it is `published`.
Dedupe key: `story:<type>:<id>:<email>`. Every email has an unsubscribe link. Publishing is often an
update rather than an insert, so the trigger fires on the change into `published`.

## 8. Risks

- **No consent step.** Someone may be featured, with photo and links, without having agreed. The
  report-a-problem control on each profile is the takedown route; admins can archive at once.
- **Instant comments** can show abuse before an admin sees it. Rate limit, hide, delete.
- **Storage growth** from inline images. Downscale on upload, as News does.

## 9. Testing

Unit tests for the rules modules, rich text directives and status transitions. New icon names go in
`index.html`. Rendering, dark mode and email delivery need a real Supabase login and are not proven by
the test suite.

## 10. Open question

News edits by a non-owner admin go to the owner's review queue. This spec lets **any admin publish
spotlight and blog directly**. If they should be queued like News, `apply_change_request` needs new
branches, and that should be decided before phase 1.
