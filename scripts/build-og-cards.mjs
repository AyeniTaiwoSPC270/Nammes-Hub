#!/usr/bin/env node
// Draws the site-level Open Graph cards into public/og/ from the one registry in api/_lib/ogPages.js.
//
// Static rather than a handler for two reasons: api/system.js is at the serverless function budget, and a
// crawler wants a URL it can fetch twice and cache -- WhatsApp refetches aggressively, so an endpoint here
// would be an invocation per preview of a picture that has not changed since the last deploy.
//
// It runs in `npm run build`, so a card can never be older than the copy it describes. The cards are also
// committed, so a dev server and a preview deploy have them without a build.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { OG_PAGES } from '../api/_lib/ogPages.js'
import { renderSiteCard } from '../api/_lib/siteCardRender.js'
import { renderStoryPageCard } from '../api/_lib/storyCardRender.js'

const OUT = 'public/og'
// One photograph per route, named for its slug. Outside public/ so only the finished card is served.
const PHOTOS = 'scripts/og-photos'

const markBuffer = await readFile('public/nammes-hub-mark.svg')
const hubMark = await readFile('public/mark/nammes-hub-mark-512.png')
await mkdir(OUT, { recursive: true })

for (const page of OG_PAGES) {
  const jpg = page.drawn
    ? await renderStoryPageCard(page.slug, { markBuffer: hubMark })
    : await renderSiteCard({ ...page, markBuffer, photoBuffer: await readFile(`${PHOTOS}/${page.slug}.jpg`) })
  await writeFile(`${OUT}/${page.slug}.jpg`, jpg)
  console.log(`[og] ${page.slug}.jpg ${(jpg.length / 1024).toFixed(0)} KB`)
}

console.log(`[og] ${OG_PAGES.length} cards written to ${OUT}/`)
