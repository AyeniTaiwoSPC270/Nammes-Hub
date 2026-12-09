#!/usr/bin/env node
// Automated accessibility sweep over the public routes.
//
// axe-core needs a real DOM and a real browser, so this shells out to @axe-core/cli against a
// `vite preview` server. It is NOT part of CI: the CLI downloads chromedriver and its reliability
// depends on the host's Chrome, so per the accessibility plan it stays a manual, quarterly check
// rather than a red build nobody can fix. The default invocation prints the routes and the command
// to run; `--run` executes it.
//
//   npm run build && npm run preview
//   node scripts/a11y-audit.mjs --run --base http://localhost:4173

import { spawnSync } from 'node:child_process'

// Public routes only. Screens behind a login cannot be reached without a session, and a sweep that
// silently audits the login redirect instead of the page is worse than one that names its limit.
const ROUTES = [
  '/',
  '/about',
  '/excos',
  '/contact',
  '/follow',
  '/outlines',
  '/curriculum',
  '/outlines/100',
  '/timetable',
  '/cgpa',
  '/events',
  '/calendar',
  '/merch',
  '/resources',
  '/news',
  '/opportunities',
  '/awards',
  '/quiz',
  '/forms',
  '/practice',
  '/cbt',
  '/login',
  '/signup',
  '/forgot-password',
  '/this-route-does-not-exist',
]

const args = process.argv.slice(2)
const run = args.includes('--run')
const baseIndex = args.indexOf('--base')
const base = baseIndex >= 0 && args[baseIndex + 1] ? args[baseIndex + 1].replace(/\/$/, '') : 'http://localhost:4173'

if (!run) {
  console.log('a11y-audit: axe is a manual quarterly check, not a CI gate.')
  console.log(`Routes: ${ROUTES.length}`)
  console.log('Build and serve, then run:')
  console.log(`  node scripts/a11y-audit.mjs --run --base ${base}`)
  process.exit(0)
}

let failed = 0
for (const route of ROUTES) {
  const url = `${base}${route}`
  const result = spawnSync('npx', ['--yes', '@axe-core/cli', url, '--exit'], { stdio: 'inherit' })
  if (result.status !== 0) {
    failed += 1
    console.error(`a11y-audit: violations on ${route}`)
  }
}

if (failed) {
  console.error(`a11y-audit: ${failed} of ${ROUTES.length} routes failed.`)
  process.exit(1)
}
console.log(`a11y-audit: ${ROUTES.length} routes clean.`)
