import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createItemImageHandler, createItemPreviewHandler } from './itemPreview.js'

const SHELL = '<!doctype html><title>shell</title>'
const WHATSAPP = { 'user-agent': 'WhatsApp/2.26.5 A' }
const EVENT = { id: 'welcome', title: 'Freshers <welcome>', description: '**Come** along', image_url: null }

function fakeRes() {
  const res = { statusCode: null, body: null, headers: {}, location: null }
  res.status = (code) => ((res.statusCode = code), res)
  res.setHeader = (key, value) => (res.headers[key] = value)
  res.send = (value) => ((res.body = value), res)
  res.redirect = (code, to) => ((res.statusCode = code), (res.location = to))
  return res
}

const clientWith = (row) => () => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }) }),
})

async function preview(query, { row = EVENT, headers = WHATSAPP } = {}) {
  const res = fakeRes()
  await createItemPreviewHandler({ getClient: clientWith(row), shell: () => SHELL })({ headers, query }, res)
  return res
}

describe('a single event or form previews as itself', () => {
  it('names the row, escaped, with its own card', async () => {
    const res = await preview({ type: 'events', id: 'welcome' })
    expect(res.body).toContain('Freshers &lt;welcome&gt;')
    expect(res.body).toContain('content="Come along"')
    expect(res.body).toContain('action=item-image&amp;type=events&amp;id=welcome')
  })

  it('serves the shell for a person, an unknown type and a missing row', async () => {
    const browser = { 'user-agent': 'Mozilla/5.0 Chrome/120' }
    expect((await preview({ type: 'events', id: 'welcome' }, { headers: browser })).body).toBe(SHELL)
    expect((await preview({ type: 'users', id: '1' })).body).toBe(SHELL)
    expect((await preview({ type: 'forms', id: 'gone' }, { row: null })).body).toBe(SHELL)
  })

  it('draws a card for a row and falls back to the section card without one', async () => {
    const draw = async (row) => {
      const res = fakeRes()
      await createItemImageHandler({ getClient: clientWith(row), logo: () => null })(
        { query: { type: 'events', id: 'welcome' } },
        res,
      )
      return res
    }
    expect((await draw(EVENT)).headers['Content-Type']).toBe('image/png')
    expect((await draw(null)).location).toBe('/og/events.jpg')
  })

  it('is where vercel.json sends a crawler, ahead of the catch-all', () => {
    const { rewrites } = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../../vercel.json'), 'utf8'))
    const at = rewrites.findIndex((rule) => rule.destination.includes('action=item-preview'))
    expect(at).toBeGreaterThan(-1)
    expect(at).toBeLessThan(rewrites.findIndex((rule) => rule.destination === '/index.html'))
  })
})
