import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  generateFixturesForSport,
  hodSlug,
  saveEdition,
  saveMatchResult,
  saveSport,
  saveSponsor,
} from './hod'

// What a data module can get wrong is not the arithmetic (that lives in api/_lib) but which table a
// write lands in, what the row carries, and whether the desk's compare-and-swap is still a
// compare-and-swap. The fake is chainable and thenable, like supabase-js.

const spy = vi.hoisted(() => ({
  upserts: [],
  inserts: [],
  updates: [],
  eqs: [],
  empty: false,
}))

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    from(table) {
      const api = {
        inserted: null,
        select: () => api,
        insert: (values) => {
          spy.inserts.push({ table, values })
          api.inserted = Array.isArray(values) ? values : [values]
          return api
        },
        upsert: (values) => {
          spy.upserts.push({ table, values })
          return api
        },
        update: (values) => {
          spy.updates.push({ table, values })
          return api
        },
        delete: () => api,
        eq: (column, value) => {
          spy.eqs.push({ table, column, value })
          return api
        },
        neq: () => api,
        in: () => api,
        order: () => api,
        single: async () => ({ data: { id: 'row' }, error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
        then: (resolve) => resolve({ data: spy.empty ? [] : api.inserted ?? [{ id: 'row' }], error: null }),
      }
      return api
    },
  },
}))

beforeEach(() => {
  spy.upserts = []
  spy.inserts = []
  spy.updates = []
  spy.eqs = []
  spy.empty = false
})

describe('hodSlug', () => {
  it('matches the table check constraint', () => {
    expect(hodSlug('NAMMES HOD Games 2026')).toBe('nammes-hod-games-2026')
    expect(hodSlug('  Athletics — 100m  ')).toBe('athletics-100m')
    expect(hodSlug('')).toBe('')
  })
})

describe('the desk save is a compare-and-swap', () => {
  it('matches on the seen updated_at and never decides updated_by itself', async () => {
    await saveMatchResult({
      id: 'm1',
      seenUpdatedAt: '2026-11-29T10:00:00.000Z',
      patch: { home_score: 2, away_score: 1, status: 'final' },
    })

    expect(spy.eqs).toEqual([
      { table: 'hod_matches', column: 'id', value: 'm1' },
      { table: 'hod_matches', column: 'updated_at', value: '2026-11-29T10:00:00.000Z' },
    ])
    const patch = spy.updates.find((call) => call.table === 'hod_matches').values
    expect(patch).not.toHaveProperty('updated_by')
    expect(patch).not.toHaveProperty('updated_at')
  })

  it('reports zero rows to the caller rather than throwing a generic error', async () => {
    spy.empty = true
    await expect(
      saveMatchResult({ id: 'm1', seenUpdatedAt: 'x', patch: { home_score: 1 } }),
    ).resolves.toEqual([])
  })
})

describe('writes are cleaned before they reach the database', () => {
  it('cleans a sport format and mints the slug from the name', async () => {
    await saveSport({
      edition_id: 'e1',
      name: 'Tug of War',
      format: { kind: 'group_knockout', qualifiers: 99, third_place: false },
    })
    const row = spy.upserts.find((call) => call.table === 'hod_sports').values
    expect(row).toMatchObject({ slug: 'tug-of-war', icon: 'trophy' })
    expect(row.format).toEqual({ kind: 'group_knockout', qualifiers: 8, third_place: false })
  })

  it('cleans the placement points scale on an edition', async () => {
    await saveEdition({ name: 'HOD Games 2026', placement_points: { 1: 50, 2: -1, 3: 2 } })
    const row = spy.upserts.find((call) => call.table === 'hod_editions').values
    expect(row.placement_points).toEqual({ 1: 20, 2: 0, 3: 2, 4: 0, 5: 0 })
  })

  it('refuses a sponsor logo that is not https', async () => {
    await expect(
      saveSponsor({ edition_id: 'e1', name: 'Acme', logo_url: 'http://acme.test/logo.png' }),
    ).rejects.toThrow(/https/)
    expect(spy.upserts).toHaveLength(0)
  })
})

describe('generation repairs rather than resets', () => {
  it('inserts only the rows that are missing', async () => {
    const teams = [
      { id: 'a', level: 100, entry: 'group' },
      { id: 'b', level: 200, entry: 'group' },
      { id: 'c', level: 300, entry: 'group' },
      { id: 'd', level: 400, entry: 'group' },
    ]
    const format = { kind: 'group_knockout', qualifiers: 4, third_place: true }
    // Six group matches, two semis, a final and a third. The first two group rows already exist.
    const existing = [
      { stage: 'group', slot: 1, home_score: 3, away_score: 0, status: 'final' },
      { stage: 'group', slot: 2, home_score: null, away_score: null, status: 'scheduled' },
    ]

    const result = await generateFixturesForSport({ sportId: 's1', teams, format, existingMatches: existing })
    const inserted = spy.inserts.find((call) => call.table === 'hod_matches').values

    expect(result).toMatchObject({ inserted: 8, skipped: 2, removed: 0 })
    expect(inserted).toHaveLength(8)
    expect(inserted.some((row) => row.stage === 'group' && row.slot === 1)).toBe(false)
  })

  it('removes a resultless row the new format no longer has, but never a played one', async () => {
    const teams = [
      { id: 'a', level: 100, entry: 'group' },
      { id: 'b', level: 200, entry: 'group' },
      { id: 'c', level: 300, entry: 'group' },
      { id: 'd', level: 400, entry: 'group' },
    ]
    const format = { kind: 'group_knockout', qualifiers: 4, third_place: true }
    const existing = [
      { id: 'q1', stage: 'quarter', slot: 1, home_score: null, away_score: null, status: 'scheduled' },
      { id: 'q2', stage: 'quarter', slot: 2, home_score: 3, away_score: 1, status: 'final' },
    ]

    const result = await generateFixturesForSport({ sportId: 's1', teams, format, existingMatches: existing })
    expect(result.removed).toBe(1)
    expect(spy.eqs).toEqual([{ table: 'hod_matches', column: 'id', value: 'q1' }])
  })
})
