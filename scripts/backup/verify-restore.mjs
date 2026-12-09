#!/usr/bin/env node
// Compares row counts between a source database and a restored copy, for the tables a restore most needs to be right
// about. Exits non-zero on any mismatch, so a drill cannot pass by being quiet.
//
// It talks to `psql` instead of pulling in a driver: the only machine that runs this (a restore drill) already has the
// postgres client, and the repository has no runtime need for `pg`.
//
// Usage:
//   SOURCE_DB_URL=... TARGET_DB_URL=... [TARGET_SCHEMA=drill_restore] node scripts/backup/verify-restore.mjs
//
// A count of 0 on both sides is reported as an empty table rather than silently passing, because "the restore worked
// and nothing was in it" is exactly the failure this drill exists to catch.

import { execFileSync } from 'node:child_process'

const TABLES = [
  'profiles',
  'admins',
  'quizzes',
  'quiz_questions',
  'quiz_answers',
  'cbt_attempts',
  'award_nominees',
  'award_votes',
  'page_views',
  'email_outbox',
  'merch_orders',
  'audit_log',
  'feature_flags',
]

const source = process.env.SOURCE_DB_URL
const target = process.env.TARGET_DB_URL
const targetSchema = process.env.TARGET_SCHEMA || 'public'

if (!source || !target) {
  console.error('SOURCE_DB_URL and TARGET_DB_URL are both required')
  process.exit(2)
}

if (!/^[a-z_][a-z0-9_]*$/.test(targetSchema)) {
  console.error(`Refusing an odd schema name: ${targetSchema}`)
  process.exit(2)
}

function count(url, table, schema) {
  const sql = `select count(*)::text from ${schema}.${table}`
  const out = execFileSync('psql', [url, '-tA', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' })
  return Number(out.trim())
}

let mismatched = 0
const rows = []
for (const table of TABLES) {
  let left
  let right
  try {
    left = count(source, table, 'public')
    right = count(target, table, targetSchema)
  } catch (error) {
    console.error(`could not count ${table}: ${error.stderr?.toString?.().trim?.() ?? error.message}`)
    process.exit(1)
  }
  const ok = left === right
  if (!ok) mismatched += 1
  rows.push({ table, source: left, restored: right, ok })
}

const width = Math.max(...rows.map((row) => row.table.length), 5)
console.log(`${'table'.padEnd(width)}  source  restored`)
for (const row of rows) {
  console.log(`${row.table.padEnd(width)}  ${String(row.source).padStart(6)}  ${String(row.restored).padStart(8)} ${row.ok ? '' : '<-- MISMATCH'}`)
}

const empty = rows.filter((row) => row.source === 0).map((row) => row.table)
if (empty.length) console.log(`\nempty on both sides (check the fixture ran): ${empty.join(', ')}`)

if (mismatched) {
  console.error(`\n${mismatched} table(s) differ. The restore is not a like-for-like copy.`)
  process.exit(1)
}
console.log('\nrestore matches the source on every checked table')
