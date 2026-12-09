# Cache tiering and pooling — what this codebase actually needs

Plan 4.1 assumed three things about the architecture. Two of them are not true here, and the plan's own rule for
4.6 — "only if the audit proves it, else close as done" — applies to both. This file is the audit.

## 1. The Supabase pooler has nothing to connect to

`api/_lib/supabaseAdmin.js` builds a **`supabase-js` client**, which speaks PostgREST over HTTPS with the service-role
key. It never opens a Postgres connection, so `SUPABASE_POOLER_URL` would be an environment variable nothing reads.
Postgres connection pooling for this site already happens on Supabase's side, in front of PostgREST, and is not
something the app can configure.

The one place a real Postgres connection exists is `pg_dump` in `.github/workflows/backup.yml`, and that correctly uses
the session pooler (port 5432) — see `docs/runbooks/restore-drill.md`. **No `SUPABASE_POOLER_URL` was added**, because a
variable that suggests pooling is configured while doing nothing is worse than its absence.

If a future script ever needs a direct connection, it takes `SUPABASE_DB_URL` (read-only, `backup_reader`) or a
purpose-built role — not the service-role HTTP client.

## 2. There is almost no server-side public content read to cache

`site_content`, `outlines`, `resources` and the events/news tables are read **from the browser** through `supabase-js`
and cached by react-query, not by a handler. The only server-side `site_content` read is a head-only probe in
`api/health.js`, and the only write is the handbook builder updating `handbook_pdf_url`. Caching either would save one
indexed read.

So the plan's Task 4 list has no call site for three of its four keys. Nothing was invented to give the cache a consumer.

## 3. What was worth doing

- **`api/_lib/cache.js`** — Upstash REST read-through with `cacheGet`/`cacheSet`/`cacheBust`, fail-open on every path,
  no global default TTL (a key must state its own window).
- **`/api/quiz?action=open`** — the one genuinely hot public read: a lecture hall full of phones polls it before a game.
  Three queries per poll (sessions, titles, player counts) collapse to one Redis `GET` for three seconds.

### Why the countdown survives a cached payload

The payload carries `serverNow` and a relative `startsInMs`. The cache entry stores `startsInMs` measured from
`cachedAt`, and a hit subtracts the elapsed time — so a three-second-old entry still yields a countdown the phone can
run on its own clock. Without that subtraction a cached response would hand every phone a clock three seconds slow.

### Why there is no CDN header

`s-maxage` on that response would cache `serverNow` at the edge, where the handler cannot re-base it. The Redis entry
is what saves the queries; the response stays `no-store`.

## Not cached, and why

- **`quiz-state`** (the plan's 2-second key). That poll is not a read: it applies `dueStep`, plays the bots' turns and
  advances the session. Serving it from cache would freeze an unwatched game on its current step — the exact failure the
  five-second tick exists to prevent. The comment is in the plan status, not just here.
- **Per-user rows.** The module has no key helper that accepts a request on purpose; a per-caller cache key is where a
  cross-user leak would come from.

## Verification

`npm test` (2899 passing), `npm run lint` exit 0 with the same 84 pre-existing warnings, `npm run build` exit 0.

**Not verified against Redis.** The hit/miss/bust behaviour is unit-tested with a fake `fetch`; that staging shows
Upstash commands rising and p95 falling needs a deployed preview and the Upstash dashboard.
