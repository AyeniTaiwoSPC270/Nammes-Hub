#!/usr/bin/env node
// `ANALYZE=1 vite build` is bash-only syntax, and half this project is developed on Windows where npm scripts run
// through cmd.exe. Setting the flag here keeps one command working in both shells.
import { spawnSync } from 'node:child_process'

const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, ANALYZE: '1' },
})
if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)
