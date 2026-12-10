#!/usr/bin/env node
// Builds public/sitemap.xml from the public content tables. Run before a deploy: `npm run sitemap`.
//
// The anon key, never the service role: every table read here is anon-readable by design, so this script cannot leak a
// row a visitor could not already fetch. Without the two environment variables it exits 0 and writes nothing — a CI
// build with placeholder credentials should not fail, and a sitemap of zero URLs is worse than the previous one.
import { writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

export const BASE = 'https://www.nammeshub.com.ng'
export const MAX_URLS = 5000

// The pages that exist regardless of content. Detail pages come from the tables below.
export const STATIC_PATHS = [
  '/',
  '/about',
  '/outlines',
  '/timetable',
  '/news',
  '/events',
  '/resources',
  '/opportunities',
  '/cgpa',
  '/forms',
]

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

/** `{ loc, lastmod }` entries to the XML Google reads. Duplicates are dropped: two routes to one page split its rank. */
export function buildSitemap(entries, { base = BASE, max = MAX_URLS } = {}) {
  const seen = new Set()
  const unique = []
  for (const entry of entries) {
    const path = typeof entry === 'string' ? entry : entry.path
    if (!path || seen.has(path)) continue
    seen.add(path)
    unique.push({ path, lastmod: typeof entry === 'string' ? null : entry.lastmod })
    if (unique.length >= max) break
  }

  const urls = unique.map(({ path, lastmod }) => {
    const loc = `${base}${path === '/' ? '/' : path}`
    const modified = lastmod ? `<lastmod>${escapeXml(String(lastmod).slice(0, 10))}</lastmod>` : ''
    return `  <url><loc>${escapeXml(loc)}</loc>${modified}</url>`
  })

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}

/** The content rows, queried with the anon key. A source that fails is skipped, not fatal: a missing table must not
 * stop the rest of the site being discoverable. */
export async function collectEntries(client) {
  const entries = STATIC_PATHS.map((path) => ({ path }))

  const sources = [
    { table: 'news', select: 'id, slug, created_at', toPath: (row) => `/news/${row.slug ?? row.id}`, lastmod: 'created_at' },
    { table: 'events', select: 'id, date', toPath: (row) => `/events/${row.id}`, lastmod: 'date' },
    {
      table: 'outlines',
      select: 'level, semester, code',
      toPath: (row) => `/outlines/${row.level}/${row.semester}/${encodeURIComponent(row.code)}`,
      lastmod: null,
    },
  ]

  for (const source of sources) {
    const { data, error } = await client.from(source.table).select(source.select)
    if (error || !data) {
      console.warn(`[sitemap] skipped ${source.table}: ${error?.message ?? 'no rows returned'}`)
      continue
    }
    for (const row of data) {
      entries.push({ path: source.toPath(row), lastmod: source.lastmod ? row[source.lastmod] : null })
    }
  }

  return entries
}

async function main() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  // The build script runs this before `vite build`, so it has to be quiet and harmless in the two places the variables
  // are absent or fake: a local build without `.env`, and CI, which passes `https://example.supabase.co`.
  if (!url || !key || url.includes('example.supabase.co')) {
    console.warn('[sitemap] no real Supabase credentials in this build; sitemap not generated')
    return
  }

  const client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const entries = await collectEntries(client)
  const xml = buildSitemap(entries)
  writeFileSync('public/sitemap.xml', xml)
  console.log(`[sitemap] wrote public/sitemap.xml with ${xml.match(/<url>/g)?.length ?? 0} URLs`)
}

if (process.argv[1] && process.argv[1].endsWith('generate-sitemap.mjs')) main()
