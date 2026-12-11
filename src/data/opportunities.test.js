import { describe, it, expect } from 'vitest'
import { getOpportunities, getOpenOpportunities, getOpportunity, opportunityPath } from './opportunities'

const fixture = [
  { id: 'mtn-foundation-scholarship', deadline: 'Sep 30, 2026' },
  { id: 'dangote-industrial-internship', deadline: 'Aug 15, 2026' },
  { id: 'petan-undergraduate-scholarship', deadline: 'Oct 20, 2026' },
  { id: 'nlng-siwes-internship', deadline: 'Jul 31, 2026' },
]

describe('getOpportunities', () => {
  it('sorts opportunities by soonest deadline first', () => {
    const result = getOpportunities(fixture)
    const deadlines = result.map((o) => new Date(o.deadline).getTime())
    for (let i = 1; i < deadlines.length; i++) {
      expect(deadlines[i]).toBeGreaterThanOrEqual(deadlines[i - 1])
    }
    expect(result[0].id).toBe('nlng-siwes-internship')
  })

  it('does not mutate the input array', () => {
    const before = fixture.map((o) => o.id)
    getOpportunities(fixture)
    expect(fixture.map((o) => o.id)).toEqual(before)
  })
})

describe('getOpenOpportunities', () => {
  const rows = [
    { id: 'past', deadline: '2026-12-10' },
    { id: 'today', deadline: '2026-12-11' },
    { id: 'later', deadline: '2026-12-31' },
  ]

  it('keeps the deadline day open and drops the day after', () => {
    expect(getOpenOpportunities(rows, '2026-12-11').map((o) => o.id)).toEqual(['today', 'later'])
  })

  it('is sorted soonest first', () => {
    expect(getOpenOpportunities(rows, '2026-12-01').map((o) => o.id)).toEqual(['past', 'today', 'later'])
  })

  it('does not mutate the input', () => {
    const before = rows.map((o) => o.id)
    getOpenOpportunities(rows, '2026-12-11')
    expect(rows.map((o) => o.id)).toEqual(before)
  })
})

describe('getOpportunity', () => {
  const rows = [{ id: 'shell-internship' }]

  it('resolves by the id in the URL', () => {
    expect(getOpportunity(rows, 'shell-internship')).toBe(rows[0])
  })

  it('returns null for an unknown or missing id', () => {
    expect(getOpportunity(rows, 'nope')).toBeNull()
    expect(getOpportunity(rows, undefined)).toBeNull()
  })

  it('builds the listing link from the same id', () => {
    expect(opportunityPath('shell-internship')).toBe('/opportunities/shell-internship')
  })
})

describe('opportunities data integrity', () => {
  it('every deadline is a valid, parseable date', () => {
    fixture.forEach((item) => {
      expect(Number.isNaN(new Date(item.deadline).getTime())).toBe(false)
    })
  })
})
