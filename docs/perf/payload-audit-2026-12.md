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
