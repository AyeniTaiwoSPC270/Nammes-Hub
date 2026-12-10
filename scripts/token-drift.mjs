#!/usr/bin/env node
// Lists raw colours written into the code instead of a token. A report, not a gate: the plan's first round is to see
// the size of the problem, and a blocking check on day one would fail on a hundred pre-existing lines and be switched
// off within a week.
//
// `src/index.css` is the one file allowed to hold hex values — it is where the tokens are defined.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOTS = ['src']
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', '.claude'])
const ALLOWED_FILES = new Set(['index.css'])
const HEX = /#[0-9a-fA-F]{3,8}\b/g
// A hex inside a comment explains the palette; it is not drift.
const COMMENT = /^\s*(\/\/|\*|\/\*)/

export function findRawColours(source) {
  return source
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line }))
    .filter(({ text }) => !COMMENT.test(text))
    .map(({ line, text }) => ({ line, matches: text.match(HEX) }))
    .filter((entry) => entry.matches)
}

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(path, out)
      continue
    }
    if (!/\.(js|jsx|css)$/.test(entry.name) || entry.name.includes('.test.')) continue
    if (ALLOWED_FILES.has(entry.name)) continue
    out.push(path)
  }
  return out
}

function main() {
  const files = ROOTS.flatMap((root) => walk(root, []))
  const report = []
  for (const file of files) {
    const hits = findRawColours(readFileSync(file, 'utf8'))
    if (hits.length) report.push({ file: relative(process.cwd(), file).split('\\').join('/'), hits })
  }

  const total = report.reduce((sum, entry) => sum + entry.hits.length, 0)
  if (!total) {
    console.log(`[drift] no raw colours outside src/index.css (${files.length} files scanned)`)
    return
  }

  console.log(`[drift] ${total} raw colour use(s) outside src/index.css, in ${report.length} files\n`)
  for (const entry of report.sort((a, b) => b.hits.length - a.hits.length)) {
    console.log(`${entry.file} — ${entry.hits.length}`)
    for (const hit of entry.hits.slice(0, 3)) console.log(`    ${hit.line}: ${hit.matches.join(' ')}`)
    if (entry.hits.length > 3) console.log(`    … ${entry.hits.length - 3} more`)
  }
  console.log('\nUse a token from DESIGN_SYSTEM.md. See docs/design/DEPRECATED.md for the convention.')
}

if (process.argv[1] && process.argv[1].endsWith('token-drift.mjs')) main()
