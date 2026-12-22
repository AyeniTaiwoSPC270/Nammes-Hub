// @vitest-environment node
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// See scripts/check-server-loads.mjs for why this runs in a separate, stricter Node.
describe('the server code', () => {
  it('loads without require()-ing an ES module, which Vercel cannot do', () => {
    const script = path.resolve(import.meta.dirname, '../../scripts/check-server-loads.mjs')
    const run = spawnSync(process.execPath, ['--no-experimental-require-module', script], {
      encoding: 'utf8',
      timeout: 60_000,
    })
    expect(run.status, run.stderr || String(run.error ?? '')).toBe(0)
  }, 70_000)
})
