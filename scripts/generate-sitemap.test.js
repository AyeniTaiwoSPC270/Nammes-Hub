import { describe, expect, it } from 'vitest'
import { STATIC_PATHS, buildSitemap, collectEntries } from './generate-sitemap.mjs'

describe('buildSitemap', () => {
  it('lists every static page under the canonical host', () => {
    const xml = buildSitemap(STATIC_PATHS)

    expect(xml).toContain('<loc>https://www.nammeshub.com.ng/</loc>')
    expect(xml).toContain('<loc>https://www.nammeshub.com.ng/outlines</loc>')
    expect(xml.match(/<url>/g)).toHaveLength(STATIC_PATHS.length)
  })

  it('drops a duplicate path, because two routes to one page split its rank', () => {
    const xml = buildSitemap(['/news', '/news'])

    expect(xml.match(/<url>/g)).toHaveLength(1)
  })

  it('writes a lastmod as a date, never a timestamp', () => {
    const xml = buildSitemap([{ path: '/news/a', lastmod: '2026-10-31T12:00:00.000Z' }])

    expect(xml).toContain('<lastmod>2026-10-31</lastmod>')
  })

  it('escapes an ampersand in a slug, because one unescaped character makes the whole file invalid xml', () => {
    const xml = buildSitemap([{ path: '/news/a&b' }])

    expect(xml).toContain('a&amp;b')
    expect(xml).not.toContain('a&b<')
  })

  it('never exceeds the 5,000-URL ceiling', () => {
    const many = Array.from({ length: 5100 }, (_, index) => `/p/${index}`)
    const xml = buildSitemap(many)

    expect(xml.match(/<url>/g)).toHaveLength(5000)
  })
})

describe('collectEntries', () => {
  const client = (tables) => ({
    from: (table) => ({
      select: async () => (tables[table] ? { data: tables[table], error: null } : { data: null, error: { message: 'relation does not exist' } }),
    }),
  })

  it('uses the slug when a news row has one and the id when it does not', async () => {
    const entries = await collectEntries(
      client({ news: [{ id: 'legacy-1', slug: null, created_at: '2026-10-01' }, { id: '2', slug: 'hello', created_at: null }] }),
    )

    expect(entries.map((entry) => entry.path)).toContain('/news/legacy-1')
    expect(entries.map((entry) => entry.path)).toContain('/news/hello')
  })

  it('keeps the static pages when a content table fails, so one missing table does not hide the site', async () => {
    const entries = await collectEntries(client({}))

    expect(entries.map((entry) => entry.path)).toEqual(STATIC_PATHS)
  })
})
