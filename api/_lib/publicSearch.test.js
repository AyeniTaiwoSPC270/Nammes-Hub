import { describe, expect, it } from 'vitest'
import { PUBLIC_SEARCH_SOURCES, rankResults, shapeGroup } from './publicSearch.js'

function fakeDb(table, rows) {
  const calls = []
  const query = {
    select: (columns) => {
      calls.push({ table, columns })
      return query
    },
    or: (filter) => {
      calls.push({ or: filter })
      return query
    },
    ilike: (column, pattern) => {
      calls.push({ ilike: column, pattern })
      return query
    },
    order: (column, options) => {
      calls.push({ order: column, options })
      return query
    },
    limit: async (limit) => {
      calls.push({ limit })
      return { data: rows, error: null }
    },
  }
  return { db: { from: (name) => (name === table ? query : {}) }, calls }
}

describe('rankResults', () => {
  it('puts a title that starts with the term above one that merely contains it', () => {
    const items = [{ title: 'Operating Systems' }, { title: 'Systems Design' }]
    expect(rankResults(items, 'systems').map((item) => item.title)).toEqual([
      'Systems Design',
      'Operating Systems',
    ])
  })

  it('falls back to alphabetical so identical ranks do not reshuffle', () => {
    const items = [{ title: 'Thermodynamics II' }, { title: 'Thermodynamics I' }]
    expect(rankResults(items, 'thermo').map((item) => item.title)).toEqual([
      'Thermodynamics I',
      'Thermodynamics II',
    ])
  })

  it('is case-insensitive and does not mutate its input', () => {
    const items = [{ title: 'CSC 301' }, { title: 'csc 101' }]
    const ranked = rankResults(items, 'CSC')
    expect(ranked).toHaveLength(2)
    expect(items[0].title).toBe('CSC 301')
  })

  it('tolerates nothing at all', () => {
    expect(rankResults(null, 'x')).toEqual([])
  })
})

describe('shapeGroup', () => {
  it('adds the group and icon and drops a row it cannot link', async () => {
    const source = PUBLIC_SEARCH_SOURCES.find((entry) => entry.id === 'outlines')
    const { db } = fakeDb('outlines', [
      { id: 1, code: 'CSC301', title: 'Operating Systems', level: 3, semester: 1 },
      { id: 2, code: '', title: 'Broken row', level: 3, semester: 1 },
      { id: 3, code: 'CSC101', title: '', level: 1, semester: 1 },
    ])
    const shaped = shapeGroup(source, await source.run(db, 'csc'), 'csc')
    expect(shaped.map((item) => item.id)).toEqual(['outline:1'])
    expect(shaped[0]).toMatchObject({
      group: 'Outlines',
      icon: 'menu_book',
      href: '/outlines/3/1/CSC301',
    })
  })

  it('encodes a code that needs it', async () => {
    const source = PUBLIC_SEARCH_SOURCES.find((entry) => entry.id === 'outlines')
    const { db } = fakeDb('outlines', [{ id: 1, code: 'CSC 301', title: 'OS', level: 3, semester: 2 }])
    const [shaped] = shapeGroup(source, await source.run(db, 'os'), 'os')
    expect(shaped.href).toBe('/outlines/3/2/CSC%20301')
  })
})

describe('the sources', () => {
  it('are the five public types, in the order the palette stacks them', () => {
    expect(PUBLIC_SEARCH_SOURCES.map((source) => source.id)).toEqual([
      'outlines',
      'news',
      'events',
      'resources',
      'opportunities',
    ])
  })

  it('search outlines on both code and title', async () => {
    const source = PUBLIC_SEARCH_SOURCES.find((entry) => entry.id === 'outlines')
    const { db, calls } = fakeDb('outlines', [])
    await source.run(db, 'csc')
    const filter = calls.find((call) => call.or)
    expect(filter.or).toBe('code.ilike.%csc%,title.ilike.%csc%')
    expect(calls.find((call) => call.limit).limit).toBe(5)
  })

  it('never reads a quiz table', async () => {
    const tables = []
    const query = {
      select: () => query,
      or: () => query,
      ilike: () => query,
      order: () => query,
      limit: async () => ({ data: [], error: null }),
    }
    const db = {
      from(name) {
        tables.push(name)
        return query
      },
    }
    for (const source of PUBLIC_SEARCH_SOURCES) await source.run(db, 'term')
    expect(tables.filter((table) => table.startsWith('quiz'))).toEqual([])
    // And the whole set is the public catalogue, so a new source is a deliberate edit here too.
    expect(new Set(tables)).toEqual(new Set(['outlines', 'news', 'events', 'resources', 'opportunities']))
  })

  it('links each opportunity to its listing and drops the closed ones', async () => {
    const source = PUBLIC_SEARCH_SOURCES.find((entry) => entry.id === 'opportunities')
    const { db } = fakeDb('opportunities', [
      { id: 'open-one', title: 'Open role', deadline: '2999-01-01' },
      { id: 'closed-one', title: 'Closed role', deadline: '2000-01-01' },
    ])
    const shaped = await source.run(db, 'role')
    expect(shaped.map((item) => item.href)).toEqual(['/opportunities/open-one'])
  })

  it('links news by slug and falls back to the legacy id', async () => {
    const source = PUBLIC_SEARCH_SOURCES.find((entry) => entry.id === 'news')
    const { db } = fakeDb('news', [
      { id: 'old-id', slug: 'a-slug', title: 'Hello' },
      { id: 'old-id-2', slug: null, title: 'World' },
    ])
    const shaped = await source.run(db, 'hello')
    expect(shaped.map((item) => item.href)).toEqual(['/news/a-slug', '/news/old-id-2'])
  })
})
