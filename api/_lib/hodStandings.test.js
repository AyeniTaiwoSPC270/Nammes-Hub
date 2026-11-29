import { describe, expect, it } from 'vitest'
import { matchRules } from './hodPresets.js'
import {
  DEFAULT_PLACEMENT_POINTS,
  groupTable,
  matchWinner,
  overallTable,
  sanitizePlacementPoints,
} from './hodStandings.js'

const team = (id, level, entry = 'group') => ({ id, level, name: `${level} Level`, entry })

const final = (home, away, homeScore, awayScore, extra = {}) => ({
  stage: 'group',
  slot: 1,
  home_team_id: home,
  away_team_id: away,
  home_score: homeScore,
  away_score: awayScore,
  status: 'final',
  ...extra,
})

describe('groupTable', () => {
  it('awards three for a win and one for a draw', () => {
    const teams = [team('a', 100), team('b', 200)]
    const table = groupTable({ teams, matches: [final('a', 'b', 2, 1)] })
    expect(table.find((r) => r.team_id === 'a')).toMatchObject({ played: 1, won: 1, points: 3, gd: 1 })
    expect(table.find((r) => r.team_id === 'b')).toMatchObject({ played: 1, lost: 1, points: 0, gd: -1 })

    const drawn = groupTable({ teams, matches: [final('a', 'b', 1, 1)] })
    expect(drawn.map((r) => r.points)).toEqual([1, 1])
  })

  it('orders by points, then goal difference, then goals for, then level', () => {
    const teams = [team('t500', 500), team('t300', 300), team('t400', 400), team('t100', 100)]
    const matches = [
      // 500 and 400 both finish on 3 points; 500 has the better goal difference.
      final('t500', 't100', 5, 0),
      final('t400', 't300', 2, 0),
      // 300 and 100 have no points; 300 has the better goal difference.
      final('t300', 't100', 2, 0),
    ]
    const table = groupTable({ teams, matches })
    expect(table.map((r) => r.team_id)).toEqual(['t500', 't400', 't300', 't100'])
  })

  it('falls back to level when two records are identical', () => {
    const teams = [team('t400', 400), team('t200', 200)]
    // No matches played: both rows are 0-0 and must not swap between calls.
    const table = groupTable({ teams, matches: [] })
    expect(table.map((r) => r.level)).toEqual([200, 400])
  })

  it('ignores a live or unplayed match, and a match whose team is not in the group', () => {
    const teams = [team('a', 100), team('b', 200)]
    const table = groupTable({
      teams,
      matches: [
        { ...final('a', 'b', 4, 0), status: 'live' },
        final('a', 'stranger', 3, 0),
      ],
    })
    expect(table.every((r) => r.played === 0)).toBe(true)
  })

  it('leaves a seeded level out of the table', () => {
    const teams = [team('a', 100), team('seed', 500, 'knockout')]
    const table = groupTable({ teams, matches: [] })
    expect(table.map((r) => r.team_id)).toEqual(['a'])
  })
})

describe('matchWinner', () => {
  it('reads the score first', () => {
    expect(matchWinner(final('a', 'b', 2, 1))).toBe('home')
    expect(matchWinner(final('a', 'b', 0, 3))).toBe('away')
  })

  it('refuses to call a level knockout tie without penalties', () => {
    expect(matchWinner({ ...final('a', 'b', 1, 1), stage: 'semi' })).toBeNull()
    expect(matchWinner({ ...final('a', 'b', 1, 1), stage: 'semi', home_pens: 4 })).toBeNull()
  })

  it('uses a decided shootout', () => {
    expect(matchWinner({ ...final('a', 'b', 1, 1), stage: 'semi', home_pens: 4, away_pens: 3 })).toBe('home')
    expect(matchWinner({ ...final('a', 'b', 0, 0), stage: 'final', home_pens: 2, away_pens: 5 })).toBe('away')
  })

  it('does not count a match without both scores', () => {
    expect(matchWinner({ ...final('a', 'b', 2, null), status: 'scheduled' })).toBeNull()
  })
})

describe('overallTable', () => {
  const sports = ['football', 'basketball']

  it('sums placement points and counts medals', () => {
    const table = overallTable({
      levels: [100, 200, 300, 400, 500],
      sports,
      placementsBySport: {
        football: [
          { level: 400, place: 1 },
          { level: 300, place: 2 },
          { level: 200, place: 3 },
        ],
        basketball: [
          { level: 400, place: 1 },
          { level: 500, place: 2 },
        ],
      },
      points: { 1: 5, 2: 3, 3: 1 },
    })

    const four = table.find((r) => r.level === 400)
    expect(four).toMatchObject({ points: 10, golds: 2, silvers: 0, bronzes: 0, position: 1 })
    expect(table.find((r) => r.level === 300)).toMatchObject({ points: 3, silvers: 1 })
    expect(table.find((r) => r.level === 200)).toMatchObject({ points: 1, bronzes: 1 })
    expect(table.find((r) => r.level === 100)).toMatchObject({ points: 0 })
  })

  it('breaks a points tie on golds, then silvers, then level', () => {
    const table = overallTable({
      levels: [100, 200, 300],
      sports: ['a', 'b', 'c', 'd', 'e', 'f'],
      placementsBySport: {
        a: [{ level: 100, place: 1 }],
        b: [{ level: 200, place: 3 }],
        c: [{ level: 200, place: 3 }],
        d: [{ level: 200, place: 3 }],
        e: [{ level: 200, place: 3 }],
        f: [{ level: 200, place: 3 }],
      },
    })
    // 100 has one gold for five points; 200 has five bronzes for the same five. Gold wins.
    expect(table[0]).toMatchObject({ level: 100, points: 5, golds: 1 })
    expect(table[1]).toMatchObject({ level: 200, points: 5, golds: 0, bronzes: 5 })
  })

  it('ignores a placement for a level that does not exist and an out-of-range place', () => {
    const table = overallTable({
      levels: [100],
      sports: ['a'],
      placementsBySport: { a: [{ level: 900, place: 1 }, { level: 100, place: 9 }] },
    })
    expect(table).toEqual([{ level: 100, points: 0, golds: 0, silvers: 0, bronzes: 0, position: 1 }])
  })
})

describe('sanitizePlacementPoints', () => {
  it('fills the defaults when nothing is stored', () => {
    expect(sanitizePlacementPoints(undefined)).toEqual({ 1: 5, 2: 3, 3: 1, 4: 0, 5: 0 })
    expect(sanitizePlacementPoints({})).toEqual({ ...DEFAULT_PLACEMENT_POINTS, 4: 0, 5: 0 })
  })

  it('clamps values to 0-20 and keeps integer keys only', () => {
    const points = sanitizePlacementPoints({ '1': 99, 2: -4, three: 7, 3: 2.6 })
    expect(points).toEqual({ 1: 20, 2: 0, 3: 3, 4: 0, 5: 0 })
  })

  it('treats junk as the default rather than NaN', () => {
    const points = sanitizePlacementPoints({ 1: 'lots', 2: {}, 3: null })
    expect(points).toEqual({ 1: 5, 2: 3, 3: 1, 4: 0, 5: 0 })
  })
})

describe('groupTable with a sport’s own rules', () => {
  it('defaults to 3/1/0 when no rules are passed, so old callers are untouched', () => {
    const table = groupTable({
      teams: [team('a', 100), team('b', 200)],
      matches: [final('a', 'b', 1, 0)],
    })
    expect(table.find((row) => row.team_id === 'a')).toMatchObject({ points: 3, won: 1 })
    expect(table.find((row) => row.team_id === 'b')).toMatchObject({ points: 0, lost: 1 })
  })

  it('pays basketball 2 for a win and 1 for a loss', () => {
    const table = groupTable({
      teams: [team('a', 100), team('b', 200)],
      matches: [final('a', 'b', 78, 71)],
      rules: matchRules('basketball'),
    })
    expect(table.find((row) => row.team_id === 'a').points).toBe(2)
    expect(table.find((row) => row.team_id === 'b').points).toBe(1)
  })

  it('pays volleyball a point for losing 2-3 but nothing for 0-3', () => {
    const table = groupTable({
      teams: [team('a', 100), team('b', 200), team('c', 300), team('d', 400)],
      // a beat b 3-0, c lost to d 2-3.
      matches: [final('a', 'b', 3, 0), final('c', 'd', 2, 3)],
      rules: matchRules('volleyball'),
    })
    expect(table.find((row) => row.team_id === 'a').points).toBe(3)
    expect(table.find((row) => row.team_id === 'b').points).toBe(0)
    expect(table.find((row) => row.team_id === 'c').points).toBe(1)
    expect(table.find((row) => row.team_id === 'd').points).toBe(3)
  })

  it('does not pay the volleyball bonus twice for a win earlier in the table', () => {
    // a won 3-0, so it has three sets in its cumulative `gf`; losing the next one 0-3 must pay nothing.
    const table = groupTable({
      teams: [team('a', 100), team('b', 200), team('c', 300)],
      matches: [final('a', 'b', 3, 0), final('a', 'c', 0, 3)],
      rules: matchRules('volleyball'),
    })
    const row = table.find((entry) => entry.team_id === 'a')
    expect(row).toMatchObject({ played: 2, won: 1, lost: 1, points: 3 })
  })

  it('adds chess halves to the board-points column and keeps a team draw', () => {
    const table = groupTable({
      teams: [team('a', 100), team('b', 200)],
      matches: [final('a', 'b', 3.5, 1.5)],
      rules: matchRules('chess'),
    })
    const row = table.find((entry) => entry.team_id === 'a')
    expect(row).toMatchObject({ points: 2, won: 1, gf: 3.5, ga: 1.5, gd: 2 })
    const drawn = groupTable({
      teams: [team('a', 100), team('b', 200)],
      matches: [final('a', 'b', 2.5, 2.5)],
      rules: matchRules('chess'),
    })
    expect(drawn.every((entry) => entry.points === 1)).toBe(true)
  })
})
