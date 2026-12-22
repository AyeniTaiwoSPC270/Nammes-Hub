#!/usr/bin/env node
// Imports every server entry point and handler, to be run with `--no-experimental-require-module`.
//
// Vercel's loader cannot `require()` an ES module; a current local Node can. A CommonJS dependency that starts
// pulling in an ESM-only one therefore passes the tests and the build, then crashes every function that imports
// it. That took out the email worker, the calendar feed and the link previews at once. The flag makes Node as
// strict as Vercel, and api/_lib/serverLoads.test.js runs this with it.
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(import.meta.dirname, '..')

// Stand-ins for what some modules read as they load. Nothing here connects to anything.
Object.assign(process.env, {
  SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'load-check',
  RESEND_API_KEY: 're_load_check',
})

const files = ['api', 'api/_lib/handlers'].flatMap((dir) =>
  readdirSync(path.join(ROOT, dir))
    .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
    .map((name) => `${dir}/${name}`),
)

const failures = []
for (const file of files) {
  try {
    await import(pathToFileURL(path.join(ROOT, file)).href)
  } catch (error) {
    failures.push(`${file}: ${error.code ?? error.name} ${String(error.message).split('\n')[0]}`)
  }
}

if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log(`${files.length} server files load`)
process.exit(0)
