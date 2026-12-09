-- Foreign keys with no covering index, plus indexes nothing has read.
--
-- Run against staging first, never production: the second query reads `pg_stat_user_indexes`, which is only meaningful
-- on a database that has served traffic, and staging's counters say nothing about production's.
--
-- The audit output for the first run (2026-12-09, staging) is in docs/db/fk-index-audit-2026-11.md, and the migration it
-- produced is supabase/migrations/20261110090000_fk_index_coverage.sql.

-- 1. FKs whose column has no index at all. `a.attnum = any(i.indkey)` covers a composite index that leads with the
--    column, which is what a delete or a join actually needs.
select
  con.conrelid::regclass::text as table_name,
  a.attname as fk_col,
  format(
    'create index if not exists %I on public.%I (%I);',
    con.conrelid::regclass::text || '_' || a.attname || '_idx',
    con.conrelid::regclass::text,
    a.attname
  ) as ddl
from pg_constraint con
join unnest(con.conkey) k(attnum) on true
join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum
where con.contype = 'f'
  and con.connamespace = 'public'::regnamespace
  and not exists (
    select 1 from pg_index i
    where i.indrelid = con.conrelid and a.attnum = any(i.indkey)
  )
order by 1, 2;

-- 2. Indexes with zero scans since the last stats reset. Report only: an index can be idle because it guards a rare
--    delete cascade, and dropping one on a month of quiet is how a query becomes slow in exam week.
select relname, indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid)) as size
from pg_stat_user_indexes
where schemaname = 'public' and idx_scan = 0
order by pg_relation_size(indexrelid) desc;
