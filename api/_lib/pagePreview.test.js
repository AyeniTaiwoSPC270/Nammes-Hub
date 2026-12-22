import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { OG_PAGES, ogCardPath } from './ogPages.js'
import { SHARE_BOT_PATTERN, SHARE_BOT_SOURCE, isShareBot } from './shareBots.js'
import { createPagePreviewHandler } from './handlers/pagePreview.js'

// The card on a top-level route only works if three things agree: the registry (`OG_PAGES`), the rewrite in
// `vercel.json` that sends a crawler here, and this handler. The failure they prevent is the one that shipped:
// `/outlines` pasted into WhatsApp previewed as the front page, because WhatsApp read the shell's tags and
// stopped, and the shell has one set of tags for the whole site.

const SHELL = '<!doctype html><html><head><meta property="og:title" content="NAMMES HUB"></head></html>'
const ROOT = path.resolve(import.meta.dirname, '../..')
const vercel = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))

// Vercel's Node response has `status`, `send`, `json` and `redirect` and nothing else -- no `type()`. A fake that
// supplied it let a handler call a method that only exists in the test, and every request 500'd in production.
function fakeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.setHeader = (key, value) => {
    res.headers[key] = value
  }
  res.send = (value) => {
    res.body = value
    return res
  }
  return res
}

// Real User-Agents, because the point of these tests is the string matching. LinkedInBot carries `Mozilla`, and
// that is exactly why the handler asks `isShareBot` instead of the `looksLikeBrowser` check the quiz preview uses.
const CRAWLERS = {
  whatsapp: 'WhatsApp/2.26.5 A',
  facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  twitter: 'Twitterbot/1.0',
  telegram: 'TelegramBot (like TwitterBot)',
  slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  linkedin: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
}
const WHATSAPP = { 'user-agent': CRAWLERS.whatsapp }
const BROWSER = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' }

function run(query, headers = WHATSAPP, shell = () => SHELL) {
  const res = fakeRes()
  return createPagePreviewHandler({ shell })({ method: 'GET', headers, query }, res).then(() => res)
}

/** The og:image the tags name, parsed rather than grepped, so a stray match elsewhere cannot satisfy it. */
function cardOf(html) {
  return String(html).match(/property="og:image" content="([^"]+)"/)?.[1] ?? ''
}

describe('a top-level route previews as itself', () => {
  const pages = OG_PAGES.filter((page) => page.path !== '/')

  it.each(pages.map((page) => [page.slug, page]))('names its own card for %s', async (_slug, page) => {
    const res = await run({ page: page.slug })
    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toContain('text/html')
    // Absolute, or the crawler has nothing to fetch.
    expect(cardOf(res.body)).toMatch(/^https:\/\/[^/]+\/og\/[a-z-]+\.jpg$/)
    expect(cardOf(res.body)).toContain(ogCardPath(page.slug))
    // The dimensions are only claimed for a generated card, and this one is 1200x630 by construction.
    expect(res.body).toContain('property="og:image:width" content="1200"')
    expect(res.body).toContain('property="og:image:height" content="630"')
    expect(res.body).toContain('property="og:url" content="https://')
    expect(res.body).toContain(page.path)
    expect(res.body).toContain('summary_large_image')
  })

  it('gives two routes two different pictures, which is the point of the cards', () => {
    const images = new Set(OG_PAGES.map((page) => ogCardPath(page.slug)))
    expect(images.size).toBe(OG_PAGES.length)
  })

  it('carries the page title with the site name, matching what the browser hook sets', async () => {
    const res = await run({ page: 'outlines' })
    expect(res.body).toContain('<title>Course outlines · NAMMES HUB</title>')
    expect(res.body).toContain('property="og:title" content="Course outlines · NAMMES HUB"')
  })

  it('answers every scraper on the list, including the ones that send Mozilla', async () => {
    for (const [name, agent] of Object.entries(CRAWLERS)) {
      const res = await run({ page: 'outlines' }, { 'user-agent': agent })
      expect(cardOf(res.body), name).toContain(ogCardPath('outlines'))
    }
  })

  it('caches for five minutes, because a scraper refetches hard and a cold start per preview is slow', async () => {
    const res = await run({ page: 'outlines' })
    expect(res.headers['Cache-Control']).toBe('public, max-age=300')
  })

  it('serves the shell to a browser that reached the rewrite destination', async () => {
    const res = await run({ page: 'outlines' }, BROWSER)
    expect(res.body).toBe(SHELL)
    // Revalidate: index.html carries hashed asset urls, and a cached copy would point at deleted files.
    expect(res.headers['Cache-Control']).toBe('public, max-age=0, must-revalidate')
  })

  it('falls back to the shell for a slug it does not know, rather than inventing a card', async () => {
    for (const page of ['', 'nonsense', '../etc/passwd']) {
      const res = await run({ page })
      expect(res.statusCode, page).toBe(200)
      expect(res.body, page).toBe(SHELL)
    }
  })

  it('fails loudly when the built shell is missing from the bundle', async () => {
    const res = await run({ page: 'outlines' }, BROWSER, () => null)
    expect(res.statusCode).toBe(500)
  })
})

describe('the rewrite that sends a crawler here', () => {
  const rule = vercel.rewrites.find((row) => String(row.source).startsWith('/(about|'))

  it('exists, and reaches this handler', () => {
    expect(rule?.destination).toBe('/api/system?action=page-preview&page=$1')
  })

  // The failure this catches: a route added to the registry, its card drawn and its page wired, and no crawler ever
  // sent to it -- so the newest page is the one whose links still preview as the front page.
  it('covers every route in the registry except Home, which index.html already serves', () => {
    const covered = (rule?.source ?? '').match(/^\/\((.+)\)$/)?.[1].split('|') ?? []
    const expected = OG_PAGES.filter((page) => page.path !== '/').map((page) => page.path.slice(1))
    expect(covered.sort()).toEqual(expected.sort())
  })

  it('sends a page inside a section to that section card', () => {
    const nested = vercel.rewrites.find((row) => String(row.source).endsWith(')/(.*)'))
    const sections = nested.source.match(/^\/\((.+)\)\/\(\.\*\)$/)[1].split('|')
    for (const section of sections) expect(OG_PAGES.map((page) => page.slug), section).toContain(section)
  })

  it('is matched before the catch-all that serves the shell', () => {
    const index = vercel.rewrites.indexOf(rule)
    const catchAll = vercel.rewrites.findIndex((row) => row.source === '/((?!api/|assets/).*)')
    expect(index).toBeGreaterThan(-1)
    expect(index).toBeLessThan(catchAll)
  })

  // The rewrite and the handler match the same names. A name added to one and not the other is a link that is
  // routed here and then answered with the shell (or never arrives), and both look correct in review.
  it('matches exactly the agents api/_lib/shareBots.js knows', () => {
    expect(rule?.has?.[0]?.type).toBe('header')
    expect(rule?.has?.[0]?.key).toBe('user-agent')
    expect(rule?.has?.[0]?.value).toBe(SHARE_BOT_PATTERN)
    // A `has` value is matched against the whole header, so a pattern without `.*` around it never matches the
    // `WhatsApp/2.26.5 A` shape every real agent has.
    expect(SHARE_BOT_PATTERN.startsWith('(?i).*')).toBe(true)
  })

  it('agrees with the handler on every agent on the list, and on a browser being none of them', () => {
    expect(isShareBot(WHATSAPP)).toBe(true)
    expect(isShareBot(BROWSER)).toBe(false)
    for (const [name, agent] of Object.entries(CRAWLERS)) {
      expect(isShareBot({ 'user-agent': agent }), name).toBe(true)
    }
  })

  it('names the scrapers a shared link actually meets', () => {
    const value = SHARE_BOT_SOURCE.toLowerCase()
    for (const agent of ['facebookexternalhit', 'whatsapp', 'twitterbot', 'slackbot', 'linkedinbot', 'telegrambot', 'discordbot']) {
      expect(value, agent).toContain(agent)
    }
  })
})
