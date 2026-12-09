# Migration map — what would squash, and why it should not

**Verdict: do not squash yet.** Rewriting applied migration history buys nothing functional, risks a database whose
schema and files disagree, and is the one change in this repository that cannot be undone without a restore. This page
exists so the question is answered once instead of re-litigated.

## How the schema is built

1. `supabase/history/*.sql` — five files, applied in numeric order. This is the schema as it existed before the
   migration era; a rebuild starts here.
2. `supabase/migrations/*.sql` — every change since, applied in filename (timestamp) order. 105 files as of
   2026-12-09.
3. `supabase/rollbacks/<same-name>.rollback.sql` — the undo for a migration, when one was written.

A rebuild is exactly those three lists. `supabase/migrations.test.js` reads them rather than a live database, so a file
that is missing from the repository is a failure the test can see.

## What could be folded, in principle

| Group | Files | Why it is a candidate |
|---|---|---|
| HOD Games bootstrapping | `20261010120000` … `20261129160000` (12 files) | One feature built incrementally: a sport preset added, a segment table added, a column retyped. A fresh database replays each step. |
| Merch | `20261201120000_merch.sql` + 5 follow-ups | The first cut plus fixes for safeupdate, purge, and stock. |
| Quiz question types | 8 files | Widening, then widening again, plus the ordering and diagram shapes. |
| Analytics | 5 files | Rollup, custom range, admin dashboards layered on one table. |

## Why not

- **Applied history is not a description of the current schema, it is the record of what ran.** Production has run
  every file. A squash makes the repository disagree with the record, and the disagreement is invisible until someone
  rebuilds staging and gets a different schema.
- **Every one of these files carries a comment explaining a bug.** The `create index` that fixed a scan, the `check`
  that was widened because `order` and `diagram` were refused, the `drop function if exists` that stops a stale overload
  from surviving. Folding them deletes the reasoning, and the reasoning is what stops the bug coming back.
- **`supabase/migrations.test.js` is written against the files, as a list.** Guards such as "the last definition of
  `quiz_questions_shape` wins" and "every audited FK has its index" read timestamps and order. A squash renames and
  reorders the very thing those tests assert on.
- **The gain is aesthetic.** File count is not a runtime cost, and a fresh database is built once on staging. The cost
  of being wrong is a restore window of up to 24 hours (the nightly dump, `docs/runbooks/restore-drill.md`).

## What is not squashable at all

- `supabase/history/*.sql` — the baseline. Nothing before it exists.
- Anything hand-applied through the dashboard and never written back. Two known cases are recorded in `AGENTS.md`
  ("Known open bugs"): `outlines.past_questions_name` / `lecturer_notes_name` have no DDL anywhere, and `page_banners`
  has no `curriculum` row. A squash would silently make these worse by removing the only trace that they exist.
- Seed data (`supabase/seeds/*.sql`), which is content, not schema.
- Rollback files, which must keep the name of the migration they undo.

## If a squash is ever actually wanted

1. Build a fresh database from `history` + `migrations`, and dump its schema.
2. Dump production's schema the same way.
3. `diff` them. If they differ, stop: the repository is already not the source of truth, and a squash would bury that.
4. Only then write the collapsed files, run the diff again, and treat the *old* directory as the archive — `git mv`,
   never `rm`.
