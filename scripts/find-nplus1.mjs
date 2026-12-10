#!/usr/bin/env node
// Finds awaits-inside-loops that talk to Supabase: the shape where a page does 30 round trips because it has 30 rows.
//
// A heuristic, deliberately. It looks for a loop keyword, then an `await` with a Supabase call before the loop's closing
// brace, which is right far more often than it is wrong — and every hit needs a human verdict, which is the point. A
// "clever" parser would miss the two shapes that actually occur here (a `for` body and `Promise.all(ids.map(async`).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOTS = ['src', 'api']
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', '.claude'])
// The map/forEach forms are matched with anything before the dot, because the callable is rarely at the start of the
// line (`ids.map(async (id) => {`).
const LOOP = /^\s*(for\s*\(|for\s+await\s*\(|while\s*\(|.*\.(forEach|map|flatMap)\(\s*async\b)/
const SUPABASE = /\b(supabase\w*|supabaseAdmin)\s*\.\s*(from|rpc)\s*\(/

export function scanSource(source) {
  const hits = []
  const lines = source.split('\n')
  let loopStart = null
  let depth = 0
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (loopStart === null && LOOP.test(line)) {
      loopStart = index
      depth = 0
    }
    if (loopStart !== null) {
      depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length
      const awaitsSupabase = /await\b/.test(line) && SUPABASE.test(line)
      // A one-line loop (`for (const x of xs) await db.from(...)`) closes on the same line and is still a hit.
      if (awaitsSupabase) hits.push({ loopLine: loopStart + 1, callLine: index + 1, text: line.trim() })
      if (depth <= 0 && index > loopStart) loopStart = null
    }
  }
  return hits
}

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path, out)
      continue
    }
    if (!/\.(js|jsx)$/.test(entry.name) || entry.name.includes('.test.')) continue
    if (!statSync(path).isFile()) continue
    out.push(path)
  }
  return out
}

function main() {
  const files = ROOTS.flatMap((root) => walk(root, []))
  const results = []
  for (const file of files) {
    for (const hit of scanSource(readFileSync(file, 'utf8'))) {
      results.push({ file: relative(process.cwd(), file).split('\\').join('/'), ...hit })
    }
  }

  if (!results.length) {
    console.log(`[nplus1] no per-row Supabase awaits found across ${files.length} files`)
    return
  }
  console.log(`[nplus1] ${results.length} candidate(s) in ${files.length} files — each needs a verdict\n`)
  for (const hit of results) {
    console.log(`${hit.file}:${hit.loopLine} (call at ${hit.callLine})\n    ${hit.text}`)
  }
}

if (process.argv[1] && process.argv[1].endsWith('find-nplus1.mjs')) main()
