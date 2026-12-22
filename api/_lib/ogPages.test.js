import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { OG_CARD_HEIGHT, OG_CARD_WIDTH, OG_PAGES, ogCardPath, ogPage } from './ogPages.js'
import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { fitTitle } from './siteCardRender.js'

const ROOT = path.resolve(import.meta.dirname, '../..')
const CARD_DIR = path.join(ROOT, 'public/og')

// The registry, the drawn PNGs and the pages that name them are three lists that have to agree. Each of these
// failures is otherwise silent: a page naming a slug that is not in the registry renders with the home card and
// nobody notices until a link is pasted into a group chat.

function sourceFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(full, out)
    else if (/\.jsx?$/.test(entry.name)) out.push(full)
  }
  return out
}

describe('the OG card registry', () => {
  it('gives every page a unique slug, path and 1200x630 card', () => {
    const slugs = OG_PAGES.map((page) => page.slug)
    const paths = OG_PAGES.map((page) => page.path)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(new Set(paths).size).toBe(paths.length)
    for (const page of OG_PAGES) {
      expect(page.path.startsWith('/')).toBe(true)
      expect(page.title.length).toBeGreaterThan(0)
      expect(ogCardPath(page.slug)).toBe(`/og/${page.slug}.jpg`)
    }
    expect([OG_CARD_WIDTH, OG_CARD_HEIGHT]).toEqual([1200, 630])
  })

  it('has a drawn card and its own photo for every page, and no orphan card', () => {
    const drawn = readdirSync(CARD_DIR).filter((name) => /\.(jpg|png)$/.test(name)).sort()
    expect(drawn).toEqual(OG_PAGES.map((page) => `${page.slug}.jpg`).sort())
    const photographed = OG_PAGES.filter((page) => !page.drawn)
    const photos = photographed.map((page) => readFileSync(path.join(ROOT, 'scripts/og-photos', `${page.slug}.jpg`)).toString('base64'))
    expect(new Set(photos).size).toBe(photographed.length)
    for (const name of drawn) {
      // A card is a picture of copy; anything under a kilobyte is a failed draw, not a flat gradient.
      expect(statSync(path.join(CARD_DIR, name)).size).toBeGreaterThan(20 * 1024)
    }
  })

  it('fits every word of every title, including beside artwork', () => {
    ensureFonts()
    const ctx = createCanvas(OG_CARD_WIDTH, OG_CARD_HEIGHT).getContext('2d')
    for (const page of OG_PAGES) {
      const width = page.art ? 470 : 1040
      const { lines } = fitTitle(ctx, page.title, width, 2, page.art ? 84 : undefined)
      expect(lines.join(' '), page.slug).toBe(page.title)
      for (const line of lines) expect(ctx.measureText(line).width, page.slug).toBeLessThanOrEqual(width)
    }
  })

  it('is loaded on every page that names a slug, and that slug is in the registry', () => {
    const named = []
    for (const file of sourceFiles(path.join(ROOT, 'src'))) {
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(/useDocumentMeta\(\{\s*page:\s*'([^']+)'/g)) named.push([match[1], file])
    }
    expect(named.length).toBeGreaterThan(0)
    for (const [slug, file] of named) {
      expect(ogPage(slug), `${file} names a page that is not in api/_lib/ogPages.js: ${slug}`).not.toBeNull()
    }
  })

  it('serves the home card as the shell default, absolute and at the right size', () => {
    const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    expect(html).toContain(`content="https://www.nammeshub.com.ng${ogCardPath('home')}"`)
    expect(html).toContain('rel="canonical" href="https://www.nammeshub.com.ng/"')
    expect(html).toContain('property="og:image:width" content="1200"')
    expect(html).toContain('property="og:image:height" content="630"')
    // A relative og:image is dropped by every scraper that matters, which is the bug this replaced.
    expect(html).not.toContain('property="og:image" content="/')
  })

  // A client-side jump back to Home has to reset what the previous route set, or Google is told the home page is
  // /about and every share of the home page carries the other page's card. index.html covers a cold load; this
  // covers every navigation after it.
  it('names the home card from Home.jsx as well as from index.html', () => {
    expect(ogPage('home')?.path).toBe('/')
    expect(readFileSync(path.join(ROOT, 'src/pages/Home.jsx'), 'utf8')).toContain("useDocumentMeta({ page: 'home' })")
  })
})
