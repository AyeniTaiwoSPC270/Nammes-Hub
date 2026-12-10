import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// The news video feature needs three hosts the browser is allowed to reach, and `vercel.json` is the
// ONLY place that policy lives -- a meta tag would be a second copy, and there isn't one. Each entry
// below is a symptom that shipped to production before this file existed:
//   media-src without storage  -> an uploaded MP4 silently refuses to play (2026-10-26)
//   frame-src without nocookie -> the article's YouTube player builds an iframe the browser throws away
//   img-src without i.ytimg    -> the facade's thumbnail is a black box, so the video "isn't rendering"
const policy = (() => {
  const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'))
  // Found by the header itself rather than by its source pattern: the pattern is `/(.*)`, and
  // matching on that would silently start reading a different block if the rules are ever reordered.
  const headers = vercel.headers.flatMap((h) => h.headers ?? [])
  return headers.find((h) => h.key === 'Content-Security-Policy').value
})()

/** One directive's sources, e.g. `media-src` -> ["'self'", 'blob:', 'https://…']. */
function sourcesOf(directive) {
  const block = policy.split('; ').find((part) => part.startsWith(`${directive} `))
  return block ? block.slice(directive.length + 1).split(' ') : []
}

describe('the production CSP lets a news video play', () => {
  it('finds the policy at all (otherwise every assertion below is vacuous)', () => {
    expect(policy).toContain('default-src')
  })

  it('allows media and images from every Supabase project the app is built against', () => {
    // Taken from connect-src rather than hardcoded, so a project move updates this test and the
    // policy together instead of leaving an old host asserted here.
    //
    // Every host, not the first one: `vercel.json` is shared by production and the staging
    // deployment, and a policy that only names production blocks staging's own data calls and
    // uploaded pictures with a CSP error that looks like a broken page.
    const storageHosts = sourcesOf('connect-src').filter((src) => src.startsWith('https://') && src.endsWith('.supabase.co'))
    expect(storageHosts.length, 'connect-src should name the Supabase project').toBeGreaterThan(0)
    for (const host of storageHosts) {
      expect(sourcesOf('media-src'), `media-src should allow ${host}`).toContain(host)
      expect(sourcesOf('img-src'), `img-src should allow ${host}`).toContain(host)
      expect(sourcesOf('connect-src'), `connect-src should allow realtime websockets on ${host}`).toContain(`wss://${host.slice('https://'.length)}`)
    }
  })

  it('allows the click-to-load YouTube player', () => {
    expect(sourcesOf('frame-src')).toContain('https://www.youtube-nocookie.com')
  })

  it('allows the YouTube thumbnail the facade shows before the click', () => {
    expect(sourcesOf('img-src')).toContain('https://i.ytimg.com')
  })
})

// The fonts are the fourth symptom, and the one that looked like a layout bug: Workbox's runtime route re-fetches the
// stylesheet inside the service-worker context, and that fetch is judged by `connect-src`, not by the `style-src` that
// let the page's own <link> through. Three hosts have to agree, and the two Google ones are easy to leave out because
// the page loads fine on a first visit with no worker yet to intercept it.
describe('the service worker can refetch the fonts it caches', () => {
  it('allows the icon and text stylesheets the workbox route intercepts', () => {
    const connect = sourcesOf('connect-src')
    expect(connect).toContain('https://fonts.googleapis.com')
    expect(connect).toContain('https://fonts.gstatic.com')
  })

  it('still lets the page itself load those fonts', () => {
    expect(sourcesOf('style-src')).toContain('https://fonts.googleapis.com')
    expect(sourcesOf('font-src')).toContain('https://fonts.gstatic.com')
  })
})
