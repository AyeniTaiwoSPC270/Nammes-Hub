# N+1 audit (plan 4.6, Phase A)

Run with `node scripts/find-nplus1.mjs` — a heuristic that flags an `await` on a Supabase call inside a loop, then needs
a human verdict per hit. **579 files scanned, 14 candidates, 0 true N+1 at user scale.**

## The analytics path specifically

`src/data/analytics.js` is **one** call: `supabase.rpc('admin_analytics', { p_days | p_from, p_to })`. The dashboard and
the PDF export both read that same RPC, so there is no per-row fetch to batch and **no evidence for Phase B** (the
`analytics_daily` rollup). Closing Phase B, per the plan's own rule.

## Every candidate, with a verdict

| Hit | What it is | Verdict |
|---|---|---|
| `src/data/cbtAdmin.js:100,110` | Insert/delete of question ids in 500-row chunks | False positive — already batched |
| `api/_lib/emailQueue.js:11` | Outbox upsert in 500-row chunks | False positive — already batched |
| `src/data/hod.js:586` | Delete one match at a time while walking a matchday | Accepted — a matchday is a handful of rows, and the loop keeps going after one failure |
| `src/data/hod.js:612` | Update one match | Accepted — an interactive single-row edit |
| `src/data/merch.js:389` | Variant update/insert per variant | Accepted — variants per item are single digits |
| `api/_lib/handlers/quiz-battle.js:220,227` | Rating update/insert per side | False positive — two sides |
| `api/_lib/handlers/quiz-create.js:144` | Session cleanup in a failure path | Accepted — runs once, on failure |
| `api/_lib/handlers/quiz-host.js:291,294` | Auto-team assignment, one RPC per player | Accepted **deliberately** — the RPC assigns a seat under a lock; batching it would move the concurrency logic into the handler |
| `api/_lib/handlers/quiz-host.js:358` | Single nickname update | Accepted — an interactive edit |
| `api/_lib/handlers/quizBotPlay.js:73` | One update per bot turn | Accepted — bots per question are ≤ 5 |

The two that would matter at scale (`quiz-host` team assignment and bot turns) are loops over *professional*
operations, not over reads that could be one `in()`.

## Why nothing was changed

The plan expected per-row reads feeding a dashboard. There are none: the app reads lists in one query and joins them in
memory (`Map` keyed by id), which is the shape the plan wanted to convert *to*. Changing a write loop into a batch
would be a behaviour change (partial-failure semantics) for no measurable gain, so the finding is the deliverable.

## Not done

- **The p95 before/after (Task 3).** There is no change to measure, and the baseline numbers need the admin dashboard
  open on a real dataset.
- **The scanner is a heuristic.** It does not follow a call into another function, so an N+1 one layer down would be
  missed; `scripts/find-nplus1.test.js` pins the shapes it does catch.
