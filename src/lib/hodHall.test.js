import { describe, expect, it } from 'vitest'
import { hallSummary, ordinal } from './hodHall'

function bundle({ final = true } = {}) {
  return {
    edition: { id: 'e1', placement_points: { 1: 5, 2: 3, 3: 1 } },
    sports: [{ id: 's1', preset: 'football', format: { kind: 'league' } }],
    teams: [
      { id: 't100', sport_id: 's1', level: 100, name: 'Alpha' },
      { id: 't200', sport_id: 's1', level: 200, name: 'Beta' },
    ],
    matches: [
      {
        id: 'm1',
        sport_id: 's1',
        stage: 'group',
        slot: 1,
        home_team_id: 't100',
        away_team_id: 't200',
        home_score: 2,
        away_score: 0,
        status: final ? 'final' : 'scheduled',
      },
    ],
    placements: [],
  }
}

describe('hallSummary', () => {
  it('crowns the level with the most points', () => {
    const summary = hallSummary(bundle())
    expect(summary.decided).toBe(true)
    expect(summary.champion.level).toBe(100)
    expect(summary.sportChampions.map((row) => row.team.level)).toEqual([100])
  })

  it('awards nobody the cup before a result exists', () => {
    const summary = hallSummary(bundle({ final: false }))
    expect(summary.decided).toBe(false)
    expect(summary.champion).toBeNull()
    expect(summary.podium).toEqual([])
    expect(summary.sportChampions).toEqual([])
  })

  it('counts only finished matches', () => {
    expect(hallSummary(bundle()).matchCount).toBe(1)
    expect(hallSummary(bundle({ final: false })).matchCount).toBe(0)
  })
})

describe('ordinal', () => {
  it('handles the teens and the units', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd',
    ])
  })

  it('returns nothing for a place that is not a positive integer', () => {
    expect(ordinal(0)).toBe('')
    expect(ordinal(null)).toBe('')
  })
})
