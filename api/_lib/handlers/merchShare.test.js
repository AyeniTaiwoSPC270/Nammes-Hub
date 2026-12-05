import { describe, expect, it } from 'vitest'
import { createMerchShareHandler, createMerchCardHandler } from './merchShare.js'

const ITEM = {
  id: '8f14e45f-ceea-4a67-9b7f-2d3c1a0e5b11',
  name: 'NAMMES hoodie',
  price_ngn: 12000,
  image_paths: ['drop-1/hoodie.webp'],
  status: 'live',
}

function fakeRes() {
  const res = { statusCode: null, body: null, headers: {}, redirectTo: null }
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
  res.redirect = (code, to) => {
    res.statusCode = code
    res.redirectTo = to
    return res
  }
  return res
}

function fakeClient({ item = ITEM, flag = true } = {}) {
  return {
    from(table) {
      if (table === 'feature_flags') {
        return {
          select: () => ({
            eq: (_column, key) => ({
              maybeSingle: async () => ({ data: key === 'merch' && flag != null ? { enabled: flag } : null }),
            }),
          }),
        }
      }
      if (table === 'merch_items') {
        return {
          select: () => ({
            eq: (_column, id) => ({
              maybeSingle: async () => ({ data: item && item.id === id ? item : null }),
            }),
          }),
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
    storage: {
      from: () => ({
        getPublicUrl: (path) => ({
          data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/merch-images/${path}` },
        }),
      }),
    },
  }
}

const req = (id, headers = {}) => ({ query: { id }, headers })
const crawler = (id) => req(id, { 'user-agent': 'WhatsApp/2.0' })
const browser = (id) => req(id, { 'user-agent': 'Mozilla/5.0 (Linux; Android 13)' })

describe('merch-share preview', () => {
  const make = (options) => createMerchShareHandler({ getClient: () => fakeClient(options) })

  it('sends a browser on to the item page, uncached', async () => {
    const res = fakeRes()
    await make()(browser(ITEM.id), res)

    expect(res.statusCode).toBe(302)
    expect(res.redirectTo).toBe(`/merch/${ITEM.id}`)
    expect(res.headers['Cache-Control']).toBe('no-store')
  })

  it('sends a browser with a mistyped id to the store instead of a broken item page', async () => {
    const res = fakeRes()
    await make()(browser('not-a-uuid'), res)

    expect(res.redirectTo).toBe('/merch')
  })

  it('gives a crawler the item name and a card image, cached briefly', async () => {
    const res = fakeRes()
    await make()(crawler(ITEM.id), res)

    expect(res.statusCode).toBe(200)
    expect(res.body).toContain('og:title" content="NAMMES hoodie')
    expect(res.body).toContain('₦12,000')
    expect(res.body).toContain(`/merch/${ITEM.id}`)
    expect(res.body).toMatch(/og:image" content="https:\/\/[^"]+\/api\/merch-share-card\?id=/)
    expect(res.body).toContain('og:image:width" content="1200"')
    expect(res.body).toContain('og:image:height" content="630"')
    expect(res.headers['Cache-Control']).toBe('public, max-age=300')
  })

  it('escapes an admin-authored name', async () => {
    const res = fakeRes()
    await make({ item: { ...ITEM, name: '<script>"x"</script>' } })(crawler(ITEM.id), res)

    expect(res.body).not.toContain('<script>')
    expect(res.body).toContain('&lt;script&gt;')
  })

  it('shows the generic store card when the switch is off, the item is closed or the id is unknown', async () => {
    for (const options of [
      { flag: false },
      { flag: null },
      { item: { ...ITEM, status: 'closed' } },
      { item: null },
    ]) {
      const res = fakeRes()
      await make(options)(crawler(ITEM.id), res)

      expect(res.statusCode).toBe(200)
      expect(res.body).toContain('NAMMES Hub merch')
      expect(res.body).not.toContain('NAMMES hoodie')
    }
  })
})

describe('merch-share card', () => {
  const make = (options = {}, overrides = {}) =>
    createMerchCardHandler({
      getClient: () => fakeClient(options),
      fetchImage: overrides.fetchImage ?? (async () => null),
      logo: () => null,
      ...overrides,
    })

  // PNG layout: 8-byte signature, 4-byte IHDR length, "IHDR", then width and height as uint32.
  const pngSize = (buffer) => ({ width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) })

  it('draws a 1200x630 PNG for a live item, even with no photo', async () => {
    const res = fakeRes()
    await make()(crawler(ITEM.id), res)

    expect(res.statusCode).toBe(200)
    expect(res.headers['Content-Type']).toBe('image/png')
    expect(res.headers['Cache-Control']).toBe('public, s-maxage=86400')
    expect(Buffer.isBuffer(res.body)).toBe(true)
    expect(res.body.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(pngSize(res.body)).toEqual({ width: 1200, height: 630 })
  })

  it('fetches the stored photo from the public bucket URL', async () => {
    const fetched = []
    const res = fakeRes()
    await make({}, { fetchImage: async (url) => (fetched.push(url), null) })(crawler(ITEM.id), res)

    expect(fetched).toEqual([
      'https://example.supabase.co/storage/v1/object/public/merch-images/drop-1/hoodie.webp',
    ])
  })

  it('404s for a closed item, an unknown id, or the switch off', async () => {
    for (const options of [
      { item: { ...ITEM, status: 'closed' } },
      { item: null },
      { flag: false },
    ]) {
      const res = fakeRes()
      await make(options)(crawler(ITEM.id), res)
      expect(res.statusCode).toBe(404)
    }
  })
})
