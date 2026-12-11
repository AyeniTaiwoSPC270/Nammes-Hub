import { describe, it, expect } from 'vitest'
import { createOpportunityPreviewHandler, createOpportunityImageHandler } from './opportunityPreview.js'

const LISTING = {
  id: 'shell-nigeria-internship-2026-a1b2c3',
  title: 'Shell Nigeria internship',
  org: 'Shell Nigeria',
  type: 'Internship',
  deadline: '2026-12-31',
  image_url: null,
}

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

function fakeClient({ listing = LISTING, flags = { opportunities_share: true } } = {}) {
  return {
    from(table) {
      if (table === 'feature_flags') {
        return {
          select: () => ({
            eq: (_col, key) => ({ maybeSingle: async () => ({ data: key in flags ? { enabled: flags[key] } : null }) }),
          }),
        }
      }
      if (table === 'opportunities') {
        return {
          select: () => ({
            eq: (_column, value) => ({
              maybeSingle: async () => ({ data: listing && listing.id === value ? listing : null }),
            }),
          }),
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  }
}

const SHELL = '<!doctype html><html><head><meta property="og:title" content="NAMMES Hub"></head></html>'
const shell = () => SHELL
const req = (key, headers = {}) => ({ query: { key }, headers })
const crawler = (key) => req(key, { 'user-agent': 'WhatsApp/2.0' })
const browser = (key) => req(key, { 'user-agent': 'Mozilla/5.0 (Macintosh)' })

const imageKey = (html) => {
  const match = String(html).match(/\/api\/opportunity-image\?key=([^"]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

describe('opportunity-preview', () => {
  const make = (options) => createOpportunityPreviewHandler({ getClient: () => fakeClient(options), shell })

  it('gives a browser the app shell with a revalidating cache header', async () => {
    const handler = make()
    const res = fakeRes()
    await handler(browser(LISTING.id), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toBe(SHELL)
    expect(res.headers['Cache-Control']).toBe('public, max-age=0, must-revalidate')
    expect(res.headers['Content-Type']).toContain('text/html')
  })

  it('gives a crawler the title, the organisation and the deadline', async () => {
    const handler = make()
    const res = fakeRes()
    await handler(crawler(LISTING.id), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toContain('og:title" content="Shell Nigeria internship')
    expect(res.body).toContain('Shell Nigeria · Internship · Closes 31 December 2026')
    expect(res.body).toContain(`/opportunities/${LISTING.id}`)
    expect(res.body).toMatch(/og:image" content="https:\/\/[^"]+\/api\/opportunity-image\?key=/)
    expect(imageKey(res.body)).toBe(LISTING.id)
    expect(res.body).toContain('og:image:width" content="1200"')
    expect(res.headers['Cache-Control']).toBe('public, max-age=300')
  })

  it('previews the flyer itself when the listing has one', async () => {
    const handler = make({
      listing: { ...LISTING, image_url: 'https://example.supabase.co/storage/v1/object/public/news-images/f.webp' },
    })
    const res = fakeRes()
    await handler(crawler(LISTING.id), res)
    expect(res.body).toContain('og:image" content="https://example.supabase.co/storage/v1/object/public/news-images/f.webp"')
    expect(res.body).not.toContain('/api/opportunity-image')
    // A flyer's dimensions are whatever was uploaded, so no size tags are claimed for it.
    expect(res.body).not.toContain('og:image:width')
  })

  it('escapes an admin-authored title', async () => {
    const handler = make({ listing: { ...LISTING, title: '<script>"x"</script>' } })
    const res = fakeRes()
    await handler(crawler(LISTING.id), res)
    expect(res.body).not.toContain('<script>')
    expect(res.body).toContain('&lt;script&gt;')
  })

  it('serves the shell to a crawler when the id is unknown or the flag is off', async () => {
    const unknown = make({ listing: null })
    const a = fakeRes()
    await unknown(crawler('nope'), a)
    expect(a.statusCode).toBe(200)
    expect(a.body).toBe(SHELL)

    const off = make({ flags: { opportunities_share: false } })
    const b = fakeRes()
    await off(crawler(LISTING.id), b)
    expect(b.body).toBe(SHELL)
    expect(b.body).not.toContain('Shell')
  })

  it('fails loudly when the app shell is missing rather than serving nothing to a browser', async () => {
    const handler = createOpportunityPreviewHandler({ getClient: () => fakeClient(), shell: () => null })
    const res = fakeRes()
    await handler(browser(LISTING.id), res)
    expect(res.statusCode).toBe(500)
  })
})

describe('opportunity-image', () => {
  const make = (options = {}) =>
    createOpportunityImageHandler({
      getClient: () => fakeClient(options),
      fetchImage: options.fetchImage ?? (async () => null),
      logo: () => null,
    })

  const pngSize = (buffer) => ({ width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) })

  it('draws a 1200x630 card with no flyer at all', async () => {
    const handler = make()
    const res = fakeRes()
    await handler(crawler(LISTING.id), res)
    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toBe('image/png')
    expect(res.body.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(pngSize(res.body)).toEqual({ width: 1200, height: 630 })
    expect(res.headers['Cache-Control']).toBe('public, s-maxage=86400')
  })

  it('still draws the card when the flyer fetch fails', async () => {
    const handler = make({ fetchImage: async () => null })
    const res = fakeRes()
    await handler(crawler(LISTING.id), res)
    expect(res.statusCode).toBe(200)
    expect(pngSize(res.body)).toEqual({ width: 1200, height: 630 })
  })

  it('404s for an unknown id and when the switch is off', async () => {
    const unknown = make({ listing: null })
    const a = fakeRes()
    await unknown(crawler('nope'), a)
    const off = make({ flags: { opportunities_share: false } })
    const b = fakeRes()
    await off(crawler(LISTING.id), b)
    expect([a.statusCode, b.statusCode]).toEqual([404, 404])
  })
})
