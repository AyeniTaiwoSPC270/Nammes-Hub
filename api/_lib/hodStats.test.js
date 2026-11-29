import { describe, expect, it } from 'vitest'
import { champions, fanSummary, playerRows, potmLeaders, sortPlayers, sportRecords, topScorer } from './hodStats.js'

function bundle() {
  return {
    edition: { id: 'e1' },
    sports: [
      { id: 's-foot', name: 'Football', preset: 'football', format: { kind: 'league' } },
      { id: 's-chess', name: 'Chess', preset: 'chess', format: { kind: 'league' } },
    ],
    teams: [
      {
        id: 't100',
        sport_id: 's-foot',
        level: 100,
        name: null,
        players: [
          { id: 'p1', full_name: 'Ada Obi' },
          { id: 'p2', full_name: 'Bola Eze' },
        ],
      },
      {
        id: 't200',
        sport_id: 's-foot',
        level: 200,
        name: null,
        players: [{ id: 'p3', full_name: 'Chidi Umeh' }],
      },
      { id: 't300', sport_id: 's-chess', level: 300, name: null, players: [{ id: 'p4', full_name: 'Dayo Ade' }] },
    ],
    matches: [
      {
        id: 'm1',
        sport_id: 's-foot',
        stage: 'group',
        slot: 1,
        home_team_id: 't100',
        away_team_id: 't200',
        home_score: 4,
        away_score: 1,
        status: 'final',
        starts_at: '2026-11-01T10:00:00Z',
      },
      {
        id: 'm2',
        sport_id: 's-foot',
        stage: 'group',
        slot: 2,
        home_team_id: 't200',
        away_team_id: 't100',
        home_score: 0,
        away_score: 0,
        status: 'final',
        starts_at: '2026-11-02T10:00:00Z',
      },
    ],
    placements: [],
  }
}

describe('playerRows', () => {
  it('counts goals and penalties for the player but not an own goal', () => {
    const rows = playerRows(bundle(), {
      events: [
        { player_id: 'p1', kind: 'goal' },
        { player_id: 'p1', kind: 'penalty' },
        { player_id: 'p1', kind: 'own_goal' },
        { player_id: 'p2', kind: 'yellow' },
      ],
    })
    const ada = rows.find((row) => row.player.id === 'p1')
    expect(ada.goals).toBe(2)
    expect(ada.sport.id).toBe('s-foot')
    expect(ada.level).toBe(100)
    expect(rows.find((row) => row.player.id === 'p2').yellow).toBe(1)
  })

  it('ignores an event whose player is not in the edition', () => {
    const rows = playerRows(bundle(), { events: [{ player_id: 'nope', kind: 'goal' }] })
    expect(rows.every((row) => row.goals === 0)).toBe(true)
    expect(rows).toHaveLength(4)
  })

  it('attributes POTM wins to the named player', () => {
    const rows = playerRows(bundle(), { winners: [{ player_id: 'p3' }, { player_id: 'p3' }, { player_id: null }] })
    expect(rows.find((row) => row.player.id === 'p3').potm).toBe(2)
  })
})

describe('sortPlayers', () => {
  it('filters to players with something to show and ranks by goals', () => {
    const rows = playerRows(bundle(), {
      events: [
        { player_id: 'p1', kind: 'goal' },
        { player_id: 'p3', kind: 'goal' },
        { player_id: 'p3', kind: 'goal' },
      ],
    })
    const sorted = sortPlayers(rows)
    expect(sorted.map((row) => row.player.id)).toEqual(['p3', 'p1'])
    // p4 has no events at all and must not pad the table with a zero line.
    expect(sorted.some((row) => row.player.id === 'p4')).toBe(false)
  })

  it('scopes to one sport', () => {
    const rows = playerRows(bundle(), { events: [{ player_id: 'p4', kind: 'goal' }] })
    expect(sortPlayers(rows, { sportId: 's-chess' }).map((row) => row.player.id)).toEqual(['p4'])
    expect(sortPlayers(rows, { sportId: 's-foot' })).toEqual([])
  })
})

describe('topScorer and potmLeaders', () => {
  it('returns null when nobody has scored', () => {
    expect(topScorer(playerRows(bundle()))).toBeNull()
  })

  it('puts the leading scorer first', () => {
    const rows = playerRows(bundle(), {
      events: [
        { player_id: 'p1', kind: 'goal' },
        { player_id: 'p3', kind: 'goal' },
        { player_id: 'p3', kind: 'goal' },
      ],
    })
    expect(topScorer(rows).player.id).toBe('p3')
  })

  it('ranks POTM winners and drops players with none', () => {
    const rows = playerRows(bundle(), { winners: [{ player_id: 'p1' }, { player_id: 'p1' }, { player_id: 'p2' }] })
    expect(potmLeaders(rows).map((row) => row.player.id)).toEqual(['p1', 'p2'])
  })
})

describe('sportRecords', () => {
  it('ranks the biggest win by margin and the highest total', () => {
    const records = sportRecords(bundle(), 's-foot')
    expect(records.played).toBe(2)
    expect(records.biggest[0].match.id).toBe('m1')
    expect(records.biggest[0].value).toBe(3)
    expect(records.highest[0].match.id).toBe('m1')
    expect(records.highest[0].value).toBe(5)
  })

  it('never uses a scheduled or live match', () => {
    const data = bundle()
    data.matches[0].status = 'live'
    expect(sportRecords(data, 's-foot').played).toBe(1)
  })

  it('returns empty lists for a sport with no results', () => {
    const records = sportRecords(bundle(), 's-chess')
    expect(records.biggest).toEqual([])
    expect(records.highest).toEqual([])
  })
})

describe('champions', () => {
  it('names the league winner from the same applyResults the sport page uses', () => {
    const rows = champions(bundle(), () => ({ win: 3, draw: 1, loss: 0, drawAllowed: true, bonus: null }))
    const football = rows.find((row) => row.sport.id === 's-foot')
    expect(football.team.id).toBe('t100')
    // Chess has no matches at all, so it is not decided and must not claim a champion.
    expect(rows.some((row) => row.sport.id === 's-chess')).toBe(false)
  })
})

describe('fanSummary', () => {
  it('summarises the prediction league', () => {
    const summary = fanSummary([
      { points: 12, exacts: 3, nickname: 'ada' },
      { points: 7, exacts: 1, nickname: 'bola' },
      { points: 0, exacts: 0, nickname: 'chi' },
    ])
    expect(summary.entrants).toBe(3)
    expect(summary.scored).toBe(2)
    expect(summary.exacts).toBe(4)
    expect(summary.best.nickname).toBe('ada')
  })

  it('handles an empty league', () => {
    expect(fanSummary([])).toMatchObject({ entrants: 0, exacts: 0, best: null })
  })
})
