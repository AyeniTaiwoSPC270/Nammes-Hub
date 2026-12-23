# Admin Guide (NAMMES Hub)

> **Status: draft for owner review.** Everything in "Start here" was written from the code (the section list in
> `src/features/admin/lib/adminSections.js`, the screens' labels, and the database and API access rules), not from a
> walk-through. It has **not** yet been followed click by click on staging with a real admin account, so there is no
> "last verified" date. The first incoming exec should do that walk-through (step 1 of `docs/admin/handover.md`),
> fix whatever has drifted, and put the date here. Docs rot faster than code.

Two halves. **Start here** is for the executive running the Hub week to week: click-paths, no code. Everything
after the line "Engineering appendix" is for whoever maintains the code and the infrastructure.

## Start here

### 1. What the Hub is

The NAMMES Hub is the department's student site: news, events, course outlines, resources, timetables, CBT practice,
live quizzes, awards, merch and the HOD Games. You run it from **Admin** in the navbar (it appears once you are
signed in and have been made an admin). There is no admin tour video yet. The `video/` project in the repository is
the 60-second launch video, not a walk-through of this area.

### 2. Roles: admin and owner

There are exactly two roles, and the difference matters because some actions cannot be undone.

| You want to… | Admin | Owner |
|---|:-:|:-:|
| Add and edit content (outlines, resources, opportunities, excos, timetables, forms, quizzes, CBT banks, merch, HOD Games) | Yes | Yes |
| Add or edit **News**, **Events** and **Calendar** entries | Goes to the owner's **Reviews** queue first | Applies directly |
| Approve or reject changes in **Reviews** | No | Yes |
| **Delete** news, events, award seasons, categories or nominees | No | Yes |
| **Send a broadcast** email to every opted-in member | No | Yes (it cannot be recalled) |
| Read and delete **Messages** from the contact form | Read | Read and delete |
| Add or remove admins, disable an admin, delete or anonymise an account, **transfer ownership** (Users) | No | Yes |
| Open **System** (activity, server errors, app errors, email queue) and flip **Switches** | No | Yes |
| Use **Holiday Themes** | No | Yes |
| Turn on two-factor login for yourself (**Security**) | Yes | Yes |

Two-factor login: once the owner switches on `require_admin_mfa`, every admin must pass the code step before the admin
area opens. Turn it on for your own account on **Security** as soon as you are made an admin.

### 3. Everyday tasks

Open **Admin** (`/admin`); each tile is called **Manage <name>**. The search box at the top of the page finds a section or
a task by keyword, and the bell shows anything waiting for you.

**Publishing**
1. **Post news** — Manage News, add an entry (title, category, body, optional image or video). As an admin it waits in
   **Reviews** until the owner approves; as the owner it is live straight away.
2. **Publish an event** — Manage Events, add an entry. Same review rule. The **Gallery** icon on a row uploads that
   event's photos, separate from its single cover photo.
3. **Update the academic calendar** — Manage Calendar. You can paste a whole timetable in and review it before it saves.
   Changes to calendar entries go through Reviews like news.
4. **Edit the homepage hero or the president's welcome** — Manage Home Page.
5. **Change the footer and social links** — Manage Site Links. **Change a page's title, subtitle or banner image** —
   Manage Page Banners.
6. **Update the excos** — Manage Excos (name, role, photo, order, email, phone).
7. **Add a resource, opportunity or timetable** — Manage Resources, Opportunities or Timetable.
8. **Edit a course outline** — Manage Outlines. **Approve student contributions** — Manage Submissions; the tile shows
   how many are pending, and nothing a student sends is public until you approve it.
9. **Edit the downloadable handbook** — Manage Handbook edits the text and rebuilds the PDF.

**Running things**
10. **Run a form (RSVP, survey, application)** — Manage Forms: build it, share the link, read the **Responses** tabs.
11. **Run an award season** — Manage Awards. The season moves through *nominating → curating → voting → closed →
    revealed*. Curate the raw nominations into a shortlist before voting opens, and **do not reveal early**: a
    revealed award cannot be un-revealed.
12. **Host a live quiz** — Manage Live Quiz, build the quiz, then host it on the projector. Players join at `/play` with
    the code. **Add CBT practice questions** — Manage CBT Exams.
13. **Run the inter-level games** — Manage HOD Games. **Run a merch drop** — Manage Merch (see the Merch section below).
14. **Send a broadcast** (owner only) — Manage Broadcasts. Write it under **Content**, check **Look**, use **Drafts**
    to save work and **History** to see what went out. Send a test to yourself first. Email is capped by a monthly
    quota; see Cost and quotas below.
15. **Edit what a broadcast email looks like** — Manage Email Templates edits raw HTML. Change it only if you can read
    HTML; a broken template breaks every broadcast that uses it.
16. **Read messages from the contact form** — Manage Messages.

**People and safety**
17. **Add an admin** (owner only) — the person signs up at `/signup` first, then **Manage Users**, find them and make
    them an admin. (The old SQL steps are no longer needed.) Remove an admin or disable an account from the same page.
18. **Hand the owner role to someone else** (owner only) — Manage Users has **transfer ownership**. Do this *with* the
    person present, as part of `docs/admin/handover.md`.
19. **Turn a feature off in a hurry** (owner only) — Manage System → **Switches**. See "Emergency" below.
20. **See what changed and who did it** (owner only) — Manage System → **Activity**. Server and app errors are on the
    neighbouring tabs; the **Email queue** shows what is waiting and what gave up after retries.
21. **Dress the site for a season** (owner only) — Manage Holiday Themes.
22. **Look at traffic** — Manage Analytics.

**Checks**
23. **Is the site healthy?** Open `/api/health` in a browser. It answers with a short status; if it is not
    clearly healthy, or does not load at all, go to Emergency.
24. **Alerts** arrive by Telegram. If you did not expect one, read the runbook it names before changing anything.
25. **Fix a student's matric number** — see the section of that name below; it is the one task that still needs the
    Supabase dashboard.

### 4. Emergency

**When in doubt, stop the feature that is hurting, then call the owner.** Do not fix forward under pressure.

1. **Switch it off.** The owner opens Manage System → **Switches**. Real switches today: `voting`, `nominations`,
   `uploads`, `broadcasts`, `public_forms`, `news_video`, `calendar`, `holidays`, `analytics`, `require_admin_mfa`, plus
   the CBT and battle kill switches. There is **no single "site off" switch**; each one stops one thing.
2. **Open the runbook** in `docs/runbooks/` that matches what you see, and read its *Confirm in 2 minutes* part first:
   `site-down`, `cbt-degraded`, `quiz-cannot-start`, `email-worker-stalled`, `db-locked`, `cost-tripwire`,
   `secrets-rotation`, `restore-drill`, `rate-limit-drill`, `slo-baseline`.
3. **Bad deploy?** Vercel → Deployments → the last known-good deployment → promote it, or `vercel rollback`. The owner
   has access.
4. **During an exam window** follow the **Exam Week (CBT) Protocol** below. Academic questions (extra time, a missed
   window) belong to the exam officer; the admin only reports facts.

Fill this in at every handover and keep it current (names and numbers only here; never passwords):

| Role | Name | Phone | Back-up |
|---|---|---|---|
| Owner | | | |
| Second admin | | | |
| Exam officer | | | |

### 5. Monthly and quarterly chores

- **Monthly:** add the one-line cost note (Cost and quotas below); merge or close the Dependabot pull requests; read
  the feature switches and turn off anything that should not be on; check that the latest backup ran.
- **Every 90 days:** rotate the secrets in **Key rotation**.
- **Quarterly:** send the alert test (`alert-test`, in Reliability), rehearse a restore from `docs/runbooks/restore-drill.md`,
  and run the dead-code check.
- **At every handover:** `docs/admin/handover.md`.

### 6. Glossary

| Term | Plain English |
|---|---|
| Admin / owner | The two roles in section 2. Owner is a single person; admin is anyone the owner adds. |
| Two-factor login (AAL2) | Signing in with a password *and* a 6-digit code from an app. "AAL2" is the technical name for having passed the second step. |
| Switch (feature flag, kill switch) | An on/off setting under System → Switches that stops one feature without a deploy. |
| Review / change request | An admin's edit to News, Events or the calendar, held until the owner approves it. |
| RLS (row-level security) | Database rules that decide which rows each signed-in person may read or change. It is why a student cannot see another student's data. |
| RPC | A named action the app asks the database to run, such as "submit this change for review". |
| Outbox | The waiting list for outgoing email. A worker sends from it at a safe pace; **Email queue** shows it. |
| Quota | A monthly limit on a paid service. The email quota is the one most likely to be hit by a broadcast. |
| Pooler | A middleman that lets many requests share a few database connections. Mostly an engineering concern. |
| SLO | A target for how reliable the site should be, such as "the health check answers 99.9% of the time". |
| Burn rate | How fast the site is using up the room its SLO allows. High burn rate means act now. |
| P75 | The speed three out of four visitors get or better. It is what "fast enough" is measured against. |
| Migration | A numbered SQL file that changes the database. They are tried on staging before production. |
| Staging | A second, separate copy of the Hub with fake data, for practising and for risky changes. |
| Runbook | A short step-by-step page for one kind of incident. |

### 7. Where the details live

| For | Read |
|---|---|
| Incidents | `docs/runbooks/` |
| Why it is built this way | `docs/adr/` |
| Security and what is exposed | `docs/security/`, `docs/privacy/` |
| Speed and size | `docs/perf/` |
| Design rules | `DESIGN_SYSTEM.md`, `docs/design/` |
| Program status and what is left | `docs/ops/program-status-2026-12-12.md` |
| Handover | `docs/admin/handover.md` |
| Plans and specs for each feature | `docs/superpowers/` |

## Image uploads

News photos, Event cover/gallery photos, and Exco photos are capped at **5MB**, image
files only. If an upload is rejected, it's almost always the file size or the file
type — resize/compress or pick a `.jpg`/`.png`.

## Outline contribution uploads

Students can attach a file (PDF/JPG/PNG, up to **10MB**) or paste a link when
contributing a past question or notes to a course outline. Submissions start as
**pending** and won't be visible to other students until approved from
**Admin → Submissions**.

## Fixing a student's matric number

Matric numbers are set once at signup and can't be changed by the student afterward.
If someone made a typo or an account predates the Awards feature and has no matric
number on file at all, fix it directly in the Supabase dashboard's Table Editor: open
the `profiles` table, find their row by `user_id` (cross-reference `auth.users` by
email if needed), and edit `student_id` there. It must match the department format
(`240406XXX`) or the save will be rejected.

## HOD Games

**Admin → HOD Games** is one page with seven tabs: Edition, Sports, Squads, Fixtures, Desk, Fans and
Sponsors. The public page appears at `/hod-games` once the `hod_games` feature flag is on.

### Player of the Match

When a match is marked **final** on the Desk, a nomination panel opens on that match card: choose up
to four players and **Open ballot**. Voting stays open for 24 hours by default. The vote link
(`/hod-games/vote/<match>`), the closing time, the reveal and any write-ins are managed on the
**Fans** tab. A write-in never appears publicly until an admin promotes it; promotion turns it into a
nominee and moves its votes across.

The fan vote has its own switch, `feature_flags.hod_fan`, seeded **off**. Turning it off hides the
vote, prediction and leaderboard pages and refuses new write-ins; it does not take the scoreboard
down. Turn `hod_games` off to hide the whole tournament.

### Score predictions

Fans get one entry per device: a nickname and level, no account. Exact score is 5 points, the correct
result 2. A fixture locks at kick-off, or when it is marked live; a fixture with no kick-off time stays
open until the desk marks it live, and the Fans tab warns about those. Hide or rename an entry on the
Fans tab if a nickname is unsuitable.

### Match photos

Each fixture row can carry one `https://` album link (Drive folder or similar), entered on the
**Fans → Photos** table and shown as **Photos** on the public fixture. Make one folder per match:

```
HODG-<year>_<YYYY-MM-DD>_<sport-slug>_<stage>-<slot>_<home-level>-v-<away-level>
```

Example: `HODG-2026_2026-12-01_football_semi-1_300-v-400`. Name the files inside `001_<caption>.jpg`,
`002_<caption>.jpg` so the folder sorts in shooting order.

## Merch

**Admin → Merch** is one page with two tabs: **Items** and **Orders**. The public page is at `/merch`
and the `merch` feature flag is seeded **off** — turn it on in **Admin → System** when the first drop
is ready.

### Run a drop

1. **Items → New item.** Add photos, a whole-naira price, the description, the payment instructions
   (the NAMMES-owned account details) and a pickup note. Choose **preorder** with a deadline, or
   **stock** with a counted number of units. Add choices such as `L / Black`, or leave the single
   `Standard` row if there are none. Save it as a draft.
2. **Switch the item to live** when the drop opens. Open its page and use **Share this item**: your
   phone's share sheet gets `https://<site>/m/<item id>`, which previews in WhatsApp as a card with the
   photo, name and price. **Download card** saves that PNG for a status post. Share `/merch` if you want
   people to browse everything. Closing an item stops new bookings; it does not cancel orders already
   placed, and its card stops previewing as itself.
3. A student books, sees the account details and the order code, pays by bank transfer and uploads a
   receipt. **The screenshot is not proof.** Match the transfer to the expected amount and the order
   code in the narration on your bank statement or alert.
4. **Orders → open the order → Confirm paid.** With no receipt (cash or a transfer you saw in person)
   the note is required. A receipt that does not match is **Reject receipt** with a reason — the
   student is emailed and can upload another. **Cancel** requires a reason and releases the stock;
   refunds happen outside the Hub.
5. When the merch is ready, mark paid orders **ready** (one at a time, or select several and use
   **Mark selected ready**). The student is emailed the pickup note. At the handover table use
   **Collection mode**: type the order code, name or phone, check the name, tap **Mark collected**.
6. Export **Production list** for quantities to order from the tailor, **Pickup list** for the table,
   and **All orders** for records. The three buttons are at the top of Orders.

Only unpaid **Booked** orders expire (default 7 days); a receipt already with an admin waits without a
clock. A per-person limit and a five-open-order cap stop one account hoarding stock. The admin bell's
**Merch receipts** group links straight to the receipt queue.

### Receipts and privacy

Receipts live in a private bucket. An admin opens one through **Open receipt**, which creates a
five-minute link; never share that link. Receipt files older than 60 days on collected, cancelled or
expired orders can be deleted with **Purge old receipts** — the order records stay. Emails honour the
`merch` flag: with the switch off, no merch email is sent, though existing orders can still be
fulfilled from the Orders tab.

### Starting over

**Danger zone → Delete all merch** (at the bottom of either Merch tab) wipes the store: every item,
choice and order, every queued merch email, the merch audit rows, every uploaded photo and receipt,
and it switches the `merch` flag off. Type `DELETE ALL MERCH` to arm the button. The tables, settings
and email templates stay, so you can set up the next drop immediately; the data itself cannot be
recovered. Export the Orders CSVs first if the records matter.

---

# Engineering appendix

Everything below is for whoever maintains the code and the infrastructure. It is accurate for the code as it stands,
but it assumes you are comfortable with the Supabase dashboard, Vercel and a terminal.

## Where the admin area is (reference)

The tiles on `/admin` come from one list, `src/features/admin/lib/adminSections.js`, so that file is the source of
truth for what exists and who can see it (`ownerOnly: true` hides a tile from admins). Add a screen there and it
shows up on the dashboard.

## Creating the first owner

This is the one time the Users page cannot help, because nobody is an admin yet to use it. Only use it on a brand-new
project (or one with no owner); every later admin is added from **Manage Users**, and the owner role moves with
**transfer ownership** there.

1. Sign up on the site at `/signup` with the owner's email.
2. In the Supabase dashboard → **SQL Editor**, find the account: `select id, email from auth.users;`
3. Make it the owner: `insert into admins (user_id, is_owner) values ('<that-id>', true);`

The SQL editor runs with full database rights, which is why this works when the app's own rules (which only let an
owner add admins) would refuse. Sign out and back in, and **Admin** appears in the navbar.

## Staging

A second, free Supabase project (`Nammes-hub staging`, ref `hsrlqubjycwmyfxchkwv`) mirrors the schema so
a migration, a backup drill or a risky change is rehearsed before it reaches production.

- **Where it lives:** `https://nammes-hub-staging.vercel.app`, a preview deployment of the `staging`
  branch, which is kept fast-forwarded to `master`. Pushing to `staging` builds a new deployment, but
  Vercel gives it a fresh per-deployment hostname, so **re-point the stable alias** after a push:
  `npx vercel alias set <new deployment url> nammes-hub-staging.vercel.app`. The keepalive workflow
  reads the alias from the `STAGING_URL` repository variable, so it does not need touching.
- **Keys** live in `.env.staging` (gitignored; `.env.staging.example` shows the shape) and in Vercel's
  **Preview** environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` and `VITE_APP_ENV=staging`. Production values must never appear in either
  place. Preview deployments therefore read staging data. `npm run seed:staging` fills it.
- **The schema is built from the repository, not the dashboard.** Apply `supabase/history/*.sql` in
  numeric order, then every `supabase/migrations/*.sql` in filename order. The staging project stands at
  108 files and 97 public tables. If the direct database host is unreachable (it is IPv6-only on some
  networks), run the same files through the Management API with `SUPABASE_ACCESS_TOKEN` set.
- **Preview deployments sit behind Vercel Authentication.** Open one in a browser while signed in to Vercel, or bypass it from a terminal with `vercel curl <url>`. The weekly keepalive job pings the
  Supabase project first — that ping is what stops a free project pausing — and treats a 401 from the
  protected deployment as the expected answer. Add the `VERCEL_AUTOMATION_BYPASS_SECRET` repository
  secret (Project Settings → Deployment Protection) to have it read `/api/health` as well.
- **Fixtures are the default test data.** `npm run seed:staging` upserts fixed ids, so running it twice
  changes nothing. It seeds one owner, eighteen students, a live quiz, a CBT course and exam, an event,
  a form with two responses and a few page views. Anything created by hand in staging is disposable —
  re-running the seed does not delete it.
- **Promoting a migration** means applying the same file to production in the SQL editor, after it has
  run cleanly here. Never copy data between the two; only SQL files move.

## Rate limits

Public writes are counted in Upstash Redis (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, both required
in Vercel for Production and Preview). A caller over the limit gets **429 Too many requests. Try again in a minute.**
with a `Retry-After` header. The counters live under `rl:<bucket>:<actor>`; the actors are:

| Bucket | Limit | Actor |
|---|---|---|
| `contact` (contact / report / feedback) | 30/min | address |
| `form` (anonymous form responses) | 30/min | address |
| `vote` (HOD player of the match) | 20/min | device, falling back to address |
| `prediction` (HOD score predictions) | 30/min | address |
| `quiz-join` | 120/min | address |

- **A ballot keys on the device, not the address**, because a lecture hall shares one campus address and every
  student behind it must still vote once. Over the limit here means one device is retrying, not a whole class.
- **Votes fail closed, everything else fails open.** If Upstash is unreachable, votes are refused for the length of
  the outage; contact, forms and quiz joins carry on without a counter. Refusing votes is a complaint, accepting
  unlimited ones is an election nobody trusts.
- **A `vote` 429 during an outage is expected, not a bug.** Check the Upstash dashboard and the `UPSTASH_*` values
  before suspecting the app.
- **Nothing here counts an authenticated admin request**, and `/api/health` is never limited (UptimeRobot probes it).

## Performance

- **The site does not use a Postgres connection pool, and cannot.** The browser and the serverless functions talk to
  Supabase through PostgREST over HTTPS (`supabase-js`), so connection pooling happens on Supabase's side and there is
  no pooler URL to configure. The only real Postgres connection is the nightly `pg_dump`, which uses the session
  pooler on port 5432. See `docs/runbooks/restore-drill.md`.
- **There is one server-side read cache**, `api/_lib/cache.js`, over the same Upstash Redis as the rate limiter. It
  currently holds only `/api/quiz?action=open` for three seconds, because that is the one public read a lecture hall
  of phones hammers. A cache outage is invisible: every read falls back to the database.
- **Everything else is cached in the browser** by react-query, and invalidated on write by the data modules in
  `src/data`. Clearing it for a student means a hard refresh; there is no server-side switch.
- **Watching Upstash usage:** dashboard → the `nammes-hub` database → Commands. The free tier is 10,000 commands a day;
  rate limiting and the quiz-open cache share it. A sudden jump to thousands means a burst, a retry loop in a client, or
  a poll interval that was lowered somewhere.

## Reliability

Two numbers, both checked from **outside** the site, so they describe what a student experiences rather than what the
server believes about itself.

| SLO | Target | Where it is measured |
|---|---|---|
| Availability | **99.5%** of 5-minute probes | UptimeRobot → `https://www.nammeshub.com.ng/api/health` |
| Latency | **p95 under 500 ms** for API responses | Sentry performance, one week of baseline in `docs/runbooks/slo-baseline.md` |

- **What the health probe checks.** It opens one head-only read against `site_content` with the public key and answers
  `{ ok, version, latencyMs }`. `version` is the first seven characters of the deployed commit, which is how you tell
  whether a fix is actually live. It never reveals a table, a credential or a dependency breakdown.
- **A 200 means the API and the database both answered.** A 503 means one of them did not; restart the investigation
  from the Supabase project's status, not from the React app.
- **`429`** is a rate limit doing its job (see above) — not an outage. **`504`** is a serverless timeout: look at the
  function's duration in Vercel before changing code. **`500`** is a real error; it has a row in Admin → Errors.
- **Test the alert channel quarterly, or after touching Vercel envs.** `POST /api/system?action=alert-test` with an
  admin token sends one message to the ops group; a 502 means the message was not delivered and the alerting is not
  actually working. This is the sibling of the `system-test` button.
- **Exam windows halve the threshold.** During a CBT window, treat a 15-minute dip as a failure worth waking up for
  (see the Exam Week protocol below); outside it, wait for a confirmed burn across two probes.
- **Real-user speed** arrives in the same Sentry project as `web-vital` events (LCP, INP, CLS, TTFB) tagged by route
  template, never by URL. They are informational, not errors: they do not count towards the issue stream. Production
  only — a developer's laptop is not a student's phone. See `docs/perf/web-vitals-2026-12.md`.
- **Review on the first Monday of the month:** UptimeRobot's percentage, Sentry's event count against the 5,000 free
  events, and Upstash's command count. A number that moved needs an explanation, not a shrug.

## Database retention

Two tables used to grow forever. `run_retention_sweep()` (scheduled Sundays 04:30 as `retention-sweep`) rolls every
complete Lagos day of `page_views` into `page_views_daily`, then deletes raw page views older than **13 months** and
practice runs older than **2 years**, in batches of 50,000. Each run writes one `audit_log` row with the counts, so a
number that moves unexpectedly has a row explaining it.

- **The dashboard's history survives.** `page_views_daily` is what keeps the long-range graph; the raw rows are only
  needed for the visitor-level window.
- **Deleted is deleted.** Rows older than the windows come back only from a nightly dump
  (`docs/runbooks/restore-drill.md`).
- **Foreign keys are indexed.** 35 had none; `docs/db/fk-index-audit-2026-11.md` lists them and
  `20261110090000_fk_index_coverage.sql` adds the indexes. Apply that migration to production from the SQL editor — it
  is additive and safe to run twice.

## Site search

Visitors search the public catalogue with **Ctrl/⌘ K** — outlines (by code or title), news, events, resources and
opportunities — plus four fixed commands. Quiz questions and anything behind a flag are deliberately never in it.

- **It reads as an anonymous visitor does.** The handler uses the anon key, so a drafted or flag-hidden row cannot
  surface in it; nothing needs switching on.
- **A term that finds nothing is logged.** In Vercel → the deployment's **Logs**, filter for `[search] no results`.
  Those lines are the shopping list for what the catalogue is missing. They contain the typed term and nothing else.
- **It is rate-limited** at 30 requests a minute per address. A 429 there is a held-down key, not an outage.
- **The indexes are a migration.** `20261210120000_content_search_trgm.sql` adds `pg_trgm` and six GIN indexes; without
  it search still works but scans the tables. Apply it from the SQL editor like the other additive migrations.

## Offline and app updates

The Hub installs as an app and keeps working without signal for the pages a student has already opened.

- **The service worker precaches only the shell** — `index.html`, the CSS, the icons and the chunks the first screen
  needs (about 1.5 MB). Route chunks are cached on first visit, which is why "the pages you opened still work" is the
  honest promise, not the whole site. The handbook PDF and the admin screens are never precached.
- **`/api/*` is never cached.** A stale quiz state or balance is worse than an error, so every API call goes to the
  network and fails normally offline.
- **Nobody is ever reloaded into a new version mid-game.** The update toast is withheld on `/play`, `/host` and `/cbt`;
  the worker updates and the page picks it up when the student leaves the game. `AppUpdateNotifier` still watches for a
  new deploy separately, so there can be two ways of learning about one.
- **A tab left on a deleted build repairs itself.** A route chunk from an old deploy is gone from the server, so every
  retry hits the same 404 and a plain reload is answered by the precached old shell — which is why "Try again" used to
  look dead. `forceFreshLoad()` (`src/lib/appUpdate.js`) unregisters the worker, empties the caches and loads from the
  network, and it is what the error screen's **Try again**, both update toasts' buttons and the automatic stale-build
  recovery all call. The recovery is rate-limited to once per 30 seconds and stays off `/play`, `/host` and `/cbt`; a
  second failure inside that window shows the error screen instead of reloading in a loop.
- **A tab that is simply sitting open is still told about a deploy.** `AppUpdateNotifier` reads `index.html` once a
  minute (and on returning to the tab), and `ServiceWorkerUpdater` asks for a new worker on the same rhythm, so the
  prompt does not wait for a navigation. Each new entry bundle gets its own toast; dismissing one does not silence the
  next deploy.
- **A broken worker is repaired by the student, not by you:** browser settings → clear site data for
  hub.nammes.dev. Nothing server-side can reach an installed worker.
- **If a deploy ever ships a worker that breaks the site**, the fastest fix is a revert plus a redeploy; the new worker
  installs on the next visit. Do not plan on deleting `dist/sw.js` — that leaves old workers in place.

## Funnel and experiments

Analytics → **Weekly engaged students** counts the seven product moments (`hub_view`, `outlines_open`,
`cgpa_calculate`, `quiz_join`, `quiz_complete`, `cbt_submit`, `award_vote`). The card is empty until
`20261210130000_funnel_events.sql` is applied.

- **Engaged means three or more of those in seven days.** It is the North Star, and it is the only number on the card
  that is not a raw count.
- **No personal data is stored**: no IP, no user agent, no email. A signed-in student's row carries their user id;
  an anonymous one carries a per-session visitor id. The only property kept is an optional page path.
- **Retention is 13 months**, pruned by the same sweep as page views.
- **A/B testing is a two-line recipe, not a service.** `assignVariant(userId, flagKey)` in `src/lib/abAssignment.js`
  returns `'control'` or `'treatment'`, stable per person and flag, computed in the browser. To run one: gate the new
  thing on `assignVariant(user.id, 'my-flag') === 'treatment'`, and count the funnel events each group produces. Do not
  add a third variant without changing that function in one place.

## Cost and quotas

Every service is on a free tier and **no payment method is on file**. A limit hit degrades a feature; it never produces
an invoice. `docs/ops/cost-inventory.md` lists every cap and what happens at it, and `docs/runbooks/cost-tripwire.md` is
the at-90% procedure.

- **Email pauses itself.** With `EMAIL_MONTHLY_CAP=2800` set in Vercel, the worker stops claiming emails once the
  month-to-date `sent_at` count reaches it, so a broadcast cannot die halfway through. `EMAIL_QUOTA_PAUSED=true` is the
  manual stop. Month-to-date by hand:

  ```sql
  select count(*) from public.email_outbox where sent_at >= date_trunc('month', now() at time zone 'utc');
  ```

- **The other caps are watched, not enforced.** Resend, Sentry, Upstash, Supabase and Vercel each send their own usage
  mail; the monthly review below reads them.
- **Monthly cost note** — one line per month, in this file: `YYYY-MM — highest usage = <item> at <n>% — action: none`.

## Key rotation

Rotate `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET`, `RESEND_API_KEY`, `UPSTASH_*` and `WEBHOOK_SECRET`
every 90 days, and immediately if one leaks. Follow `docs/runbooks/secrets-rotation.md`: create the new
value, set it in Vercel, redeploy and verify, then revoke the old one — never the other way round. Record
the date below.

| Secret | Last rotated |
|---|---|
| Service-role key | _not yet recorded_ |
| Turnstile secret | _not yet recorded_ |
| Resend API key | _not yet recorded_ |
| Webhook secret | _not yet recorded_ |

## Exam Week (CBT) Protocol

72 hours before the first exam window:

- **Freeze non-essential deploys.** Only exam-critical fixes ship. Merge nothing that touches routing,
auth, the quiz tick or the database unless it is the fix.
- **Confirm the rollback target.** Vercel → Deployments: know the last known-good deployment URL, and
  check that `vercel rollback` is available to the owner.
- **Staff the window** 08:00–17:00 with two admins on the phone tree, and post the student FAQ/WhatsApp
  copy before the first paper.
- **Pre-check the switches.** `cbt_enabled` is true (`select key, enabled from feature_flags`), and the
  `quiz-tick` cron is scheduled and has recent successful runs.
- **Acknowledge the `/api/health` alert** in UptimeRobot so a real page is not lost among stale ones.

One hour before each paper: run one end-to-end smoke attempt with a fixture student (start → answer →
submit) on the live site, and read the runbooks `docs/runbooks/cbt-degraded.md` and
`docs/runbooks/site-down.md`.

During the window: use the runbook's **Confirm in 2 minutes** section before changing anything. If a
question is academic (extra time, missed window), the exam officer decides; the admin only reports facts.

## Dead-code check

- **Quarterly: run `npx knip`.** It lists files and exports nothing imports, and dependencies nothing uses. Compare with
  `docs/perf/knip-report-2026-12.md`, which records what was removed, what was kept on purpose, and the known false
  positives (`psql`, the `.css` hint). Anything new goes into a cleanup PR; remove it in one reviewed commit, not drift by drift.
- **Before deleting a file knip flags, search for its name as a string.** Tests such as `supabase/migrations.test.js` read
  source files by path, and that is not an import knip can follow.
- `src/components/ui/Modal.jsx` is unconsumed on purpose (`docs/design/DEPRECATED.md`); knip will keep flagging it.

## If the admin forms don't cover something

The Supabase dashboard's **Table Editor** can view and edit any row directly, in any
table — it's a plainer spreadsheet-like interface and needs no code. Use it as a
fallback for anything the admin forms above don't handle.

## Spotlight and Blog

Both are switched **off** until you turn them on (`spotlight` and `blog` in feature flags). You can write everything first.

- **Admin → Spotlight → Profiles:** New spotlight, fill it in, then *Publish*. *Save draft* keeps it private. Check the person is happy to be featured before publishing.
- **Suggestions:** members nominate someone or themselves. *Accept as draft* copies it into a profile for you to finish.
- **Award winners:** on the Profiles tab, pick a revealed season to make one draft per winner.
- **Admin → Blog → Writers:** invite someone by the email on their account. They write at `/blog/write` and send drafts in.
- **Posts:** *Approve* publishes a submitted post; *Send back* returns it with your note.
- **Emails:** members who follow get one when something is first published, unless you untick *Email followers*.
- **Social card:** on any profile or post, downloads a tall picture for Instagram or WhatsApp, drafts included. A spotlight's card shows the first quote in the story (a line starting with `>`), or the headline if there is none. Save your changes first.
- **Design:** each has its own Design tab, like Events and News.
