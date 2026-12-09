import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Plan 4.2 wants explicit column lists everywhere, so a row-returning query cannot quietly grow into "the whole table".
// Rewriting 146 call sites in one go would be unverifiable (each one has to be narrowed against what its consumer
// actually reads, and half the consumers are screens nobody can open in CI), so this test is the ratchet instead: the
// number may fall as call sites are narrowed and may never rise.
//
// When you narrow a query, lower BASELINE in the same commit. Do not raise it to make a failure go away — a new
// `select('*')` is exactly what the plan exists to prevent.
const BASELINE = 146

const ROOTS = ['src', 'api']
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage'])

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), out)
      continue
    }
    if (!/\.(js|jsx)$/.test(entry.name) || entry.name.includes('.test.')) continue
    const path = join(dir, entry.name)
    if (!statSync(path).isFile()) continue
    const matches = readFileSync(path, 'utf8').match(/\.select\(\s*['"]\*['"]/g)
    if (matches) out.push({ path: relative(process.cwd(), path), count: matches.length })
  }
  return out
}

describe('select-star ratchet', () => {
  it('does not let a wildcard query be added', () => {
    const found = ROOTS.flatMap((root) => walk(root, []))
    const total = found.reduce((sum, file) => sum + file.count, 0)
    // The per-file breakdown is the useful part of a failure: it names where the new wildcard went.
    const worst = found
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((file) => `${file.path} (${file.count})`)
      .join(', ')

    expect(total, `select('*') call sites: ${total} (baseline ${BASELINE}). Worst: ${worst}`).toBeLessThanOrEqual(BASELINE)
  })
})
