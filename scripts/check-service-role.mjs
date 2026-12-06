#!/usr/bin/env node
// Least privilege, mechanically: the service-role key bypasses RLS, so a reference to it must live in the
// one module that builds the admin client (api/_lib/supabaseAdmin.js). A route file reading it directly
// widens the blast radius beyond review.
//
// A deliberate exception can be tagged `service-role:ok` on the same line.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const API = join(ROOT, 'api')
const ALLOWED_DIR = join(API, '_lib')
const hits = []

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (path === ALLOWED_DIR) continue
      walk(path)
    } else if (/\.(js|mjs|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      readFileSync(path, 'utf8')
        .split(/\r?\n/)
        .forEach((line, index) => {
          if (line.includes('SUPABASE_SERVICE_ROLE_KEY') && !line.includes('service-role:ok')) {
            hits.push(`${relative(ROOT, path)}:${index + 1}: ${line.trim()}`)
          }
        })
    }
  }
}

walk(API)

if (hits.length) {
  console.error('SUPABASE_SERVICE_ROLE_KEY must stay inside api/_lib:')
  for (const hit of hits) console.error(hit)
  process.exit(1)
}
console.log('service-role check: clean')
