import { describe, expect, it } from 'vitest'
import { openBallotMatchIds } from './hodView'

const now = new Date('2026-11-30T12:00:00Z').getTime()
const finalMatch = { id: 'm1', status: 'final' }
const liveMatch = { id: 'm2', status: 'live' }
const openBallot = { match_id: 'm1', closes_at: '2026-11-30T18:00:00Z', revealed_at: null }

describe('openBallotMatchIds', () => {
  it('links a ballot that is open on a final match', () => {
    expect([...openBallotMatchIds([openBallot], [finalMatch], now)]).toEqual(['m1'])
  })

  it('never links a live match, which the vote handler would refuse', () => {
    const ballot = { ...openBallot, match_id: 'm2' }
    expect(openBallotMatchIds([ballot], [liveMatch], now).size).toBe(0)
  })

  it('drops a revealed ballot and one whose deadline has passed', () => {
    const revealed = { ...openBallot, revealed_at: '2026-11-30T11:00:00Z' }
    const late = { ...openBallot, match_id: 'm3', closes_at: '2026-11-30T11:00:00Z' }
    expect(openBallotMatchIds([revealed, late], [finalMatch, { id: 'm3', status: 'final' }], now).size).toBe(0)
  })
})
