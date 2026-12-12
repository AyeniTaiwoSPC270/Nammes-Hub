#!/usr/bin/env node
// Draws the site-level Open Graph cards into public/og/ from the one registry in api/_lib/ogPages.js.
//
// Static rather than a handler for two reasons: api/system.js is at the serverless function budget, and a
// crawler wants a URL it can fetch twice and cache -- WhatsApp refetches aggressively, so an endpoint here
// would be an invocation per preview of a picture that has not changed since the last deploy.
//
// It runs in `npm run build`, so a card can never be older than the copy it describes. The PNGs are also
// committed, so a dev server and a preview deploy have them without a build.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { OG_PAGES } from '../api/_lib/ogPages.js'
import { renderSiteCard } from '../api/_lib/siteCardRender.js'

const OUT = 'public/og'

const markBuffer = await readFile('public/nammes-hub-mark.svg')
await mkdir(OUT, { recursive: true })

for (const page of OG_PAGES) {
  const png = await renderSiteCard({ ...page, markBuffer })
  await writeFile(`${OUT}/${page.slug}.png`, png)
  console.log(`[og] ${page.slug}.png ${(png.length / 1024).toFixed(0)} KB`)
}

console.log(`[og] ${OG_PAGES.length} cards written to ${OUT}/`)
