#!/usr/bin/env node
// Keeps `public/` from growing into a deploy problem: every file there is copied into `dist/` and shipped on every
// request path that references it, so a stray 40 MB asset is a bandwidth bill and a slow first paint, not a build error.
//
// `documents/` is exempt until the handbook PDF moves to Supabase Storage (plan 4.4, Task 1 — it needs the bucket to
// exist first). That exemption is deliberately narrow and should be deleted in the same commit that moves the PDF;
// leaving it in place is how a gate becomes decoration.
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export const PER_FILE_LIMIT = 2 * 1024 * 1024
export const TOTAL_LIMIT = 25 * 1024 * 1024
export const EXEMPT_PREFIXES = ['documents/']

export function isExempt(path) {
  const normalised = path.split(sep).join('/')
  return EXEMPT_PREFIXES.some((prefix) => normalised.startsWith(prefix))
}

export function evaluatePublicSize(files, { perFile = PER_FILE_LIMIT, total = TOTAL_LIMIT } = {}) {
  const counted = files.filter((file) => !isExempt(file.path))
  const exempt = files.filter((file) => isExempt(file.path))
  const totalBytes = counted.reduce((sum, file) => sum + file.size, 0)
  const oversized = counted.filter((file) => file.size > perFile).sort((a, b) => b.size - a.size)

  const problems = []
  if (oversized.length) {
    const worst = oversized.map((file) => `${file.path} (${(file.size / 1024 / 1024).toFixed(1)} MB)`).join(', ')
    problems.push(`${oversized.length} file(s) over ${(perFile / 1024 / 1024).toFixed(0)} MB: ${worst}`)
  }
  if (totalBytes > total) {
    problems.push(
      `public/ is ${(totalBytes / 1024 / 1024).toFixed(1)} MB, over the ${(total / 1024 / 1024).toFixed(0)} MB budget`,
    )
  }

  return { totalBytes, counted: counted.length, exempt: exempt.length, oversized, problems, passed: problems.length === 0 }
}

// A stray nested install is git-ignored and absent on a clean deploy, so counting it would fail every local run for a
// reason CI would never see.
const SKIP_DIRS = new Set(['node_modules'])

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path, out)
    } else if (entry.isFile()) out.push({ path: relative('public', path), size: statSync(path).size })
  }
  return out
}

function main() {
  let files
  try {
    files = walk('public', [])
  } catch (error) {
    // No public/ is not a failure; a repo without static assets has nothing to gate.
    console.log(`[public-size] nothing to check (${error.code ?? error.message})`)
    return
  }

  const result = evaluatePublicSize(files)
  const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
  console.log(
    `[public-size] ${result.counted} file(s), ${mb(result.totalBytes)} counted; ${result.exempt} exempt under ${EXEMPT_PREFIXES.join(', ')}`,
  )

  if (result.passed) return
  for (const problem of result.problems) console.error(`  ✖ ${problem}`)
  console.error('\nLarge media belongs in Supabase Storage. See docs/superpowers/plans/2026-11-09-asset-delivery.md.')
  process.exitCode = 1
}

if (process.argv[1] && process.argv[1].endsWith('check-public-size.mjs')) {
  main()
}
