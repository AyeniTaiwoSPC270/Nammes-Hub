# API payload diet — plan 4.2 status

Plan 4.2 asks for two things: no `select('*')` anywhere, and a `{ rows, meta }` paging contract on every list.

**Neither can be finished safely in one sweep, and the sweep is the part that would do damage.** There are **146**
`select('*')` call sites in non-test `src/` and `api/` code (51 files). Narrowing one is not mechanical: the column
list has to come from what the consumer actually reads, and half of those consumers are screens with no test that would
notice a missing field — a card simply renders blank. The plan's own constraint says "grep the consumer", which is one
reviewable commit per screen, not one plan.

## What landed

- **`src/lib/queryColumns.test.js`** — a ratchet. It counts `.select('*')` across `src/` and `api/` and fails when the
  number rises above `BASELINE` (146). The number may fall as call sites are narrowed; lowering the baseline is part of
  the narrowing commit. This is the plan's final gate ("grep → 0") turned into something that cannot regress while the
  burn-down happens incrementally.

## What deliberately did not land

- **No `api/_lib/listQuery.js`.** The paging helper was written and then removed: no handler returns an unbounded list
  today (`quiz-open` is capped at 60 and sorted to `LIST_LIMIT`, admin search is capped per source, the admin inbox is
  an RPC that pages server-side). Adding the helper and the `{ rows, meta }` contract with zero consumers would create a
  second way to list rows that nothing uses and every future reader has to decide about.
- **No column narrowing in this pass.** It needs the per-domain commits the plan describes, each verified against its
  screen. `src/lib/supabaseQueries.js` is the leverage point: `fetchTable()` is `select('*')` for every caller, so
  giving it a `columns` option and passing the lists from `outlines.js`, `resources.js`, `events.js` and `news.js`
  fixes several at once — but each needs its detail views read first.

## The burn-down that is actually worth doing first

1. **`src/lib/supabaseQueries.js` + its four public list callers.** Highest row counts, public, and a `fetchTable`
   signature change is one reviewable diff per caller.
2. **`api/_lib/adminSearch.js` sources.** Already explicit, listed here so nobody "fixes" them back.
3. **Admin lists** (`users`, `contactMessages`, `outlineSubmissions`) — narrowed against their table components.

Each of those should lower `BASELINE` in the same commit.

## Verification

`npm test` — the ratchet passes at 146. `npm run lint`, `npm run build` unchanged.

**Not done:** the devtools payload comparison in the plan's Task 5, because no endpoint changed shape.

## Follow-up, 2026-12-13: why the narrowing did not go ahead

The next burn-down target was `fetchTable()` and its callers. Before changing anything I checked what narrowing would
buy, and the answer was close to nothing. Recorded here so nobody repeats the check.

**The seven public list tables** (`events`, `excos`, `news`, `opportunities`, `outlines`, `resources`, `timetables`) were
compared column by column against the code. Every column has at least one reader. The only column no public screen
reads is the admin-only `email_members` flag (a boolean per row on `events`, `news` and `opportunities`), and the same
query feeds the admin editor, so even that is read somewhere.

**The weight is in columns the detail pages need.** `news.body` and the `video_*` fields, `outlines.topics`, `texts` and
`description`, and `events.description` are the wide ones. They are read by the *detail* screens, but each table has one
shared hook, so the list screen fetches them too. Narrowing the list therefore means a list/detail split: a second query
per table, a detail fetch by id or slug, and a change to every route that links between them. That is a feature-sized
change with a real chance of a blank card, not a column list.

**The server handlers** account for most of the other unbounded `select('*')` sites, and nearly all of those are in the
live-quiz path (`quiz-state`, `quiz-battle`, `quiz-cbt`, `quizSessionQuestions`). They read over the server's own network
to the database and the handler builds the response, so they are not a client payload. They are, however, exactly where
a missing column would break a game for a whole room, and CI cannot play one.

**No measurement was possible.** The staging project has almost no rows (one event, twelve timetable rows), and
production was deliberately not queried. So there is no evidence that any list is heavy enough to justify the split.

### Recommendation

Treat 4.2 as **closed at the ratchet** for now, like the closed items in 4.1: `queryColumns.test.js` still stops the
count rising, and the audit explains why it is not forced to zero. Reopen it only on evidence. The cheapest evidence is
one read-only query the owner can run in the production SQL editor:

```sql
select 'outlines' t, count(*) n, pg_size_pretty(sum(pg_column_size(o.*))) total, pg_size_pretty(sum(pg_column_size(o.topics) + pg_column_size(o.texts) + pg_column_size(o.description))) wide from outlines o
union all select 'news', count(*), pg_size_pretty(sum(pg_column_size(n.*))), pg_size_pretty(sum(pg_column_size(n.body))) from news n
union all select 'events', count(*), pg_size_pretty(sum(pg_column_size(e.*))), pg_size_pretty(sum(pg_column_size(e.description))) from events e;
```

If `total` is under about 100 KB for each table (before gzip, which typically takes a further 70% off), there is nothing
to fix. If `outlines` or `news` is well past that, the list/detail split for that one table is the work, done as its own
plan with a screen-by-screen check.
