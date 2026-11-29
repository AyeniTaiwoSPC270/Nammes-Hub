import { describe, expect, it } from 'vitest'
import {
  applyResults,
  deriveBracket,
  describeFormat,
  generateFixtures,
  knockoutSize,
  sanitizeSportFormat,
} from './hodFormat.js'

const groupFormat = { kind: 'group_knockout', qualifiers: 3, third_place: true }

const teams = [
  { id: 't100', level: 100, entry: 'group' },
  { id: 't200', level: 200, entry: 'group' },
  { id: 't300', level: 300, entry: 'group' },
  { id: 't400', level: 400, entry: 'group' },
  { id: 't500', level: 500, entry: 'knockout' },
]

const GROUP_SCORES = {
  't100:t200': [0, 1],
  't100:t300': [0, 2],
  't100:t400': [0, 3],
  't200:t300': [0, 2],
  't200:t400': [0, 1],
  't300:t400': [1, 0],
}

/** Play every group fixture to a result, keeping the stage/slot the generator gave it. */
function playGroup(rows) {
  return rows.map((row) => {
    if (row.stage !== 'group') return row
    const score = GROUP_SCORES[`${row.home_team_id}:${row.away_team_id}`]
    return { ...row, home_score: score[0], away_score: score[1], status: 'final' }
  })
}

function withResults(matches, results) {
  return matches.map((match) => {
    const result = results[`${match.stage}:${match.slot}`]
    return result ? { ...match, ...result, status: 'final' } : match
  })
}

describe('sanitizeSportFormat', () => {
  it('keeps the three real kinds', () => {
    expect(sanitizeSportFormat({ kind: 'league' })).toEqual({ kind: 'league' })
    expect(sanitizeSportFormat({ kind: 'placing' })).toEqual({ kind: 'placing' })
  })

  it('defaults a junk kind rather than trusting it', () => {
    for (const bad of [undefined, null, {}, { kind: 'direct_knockout' }, { kind: 'LEAGUE' }]) {
      expect(sanitizeSportFormat(bad)).toMatchObject({ kind: 'group_knockout', qualifiers: 4, third_place: true })
    }
  })

  it('rejects a non-integer or out-of-range qualifier count', () => {
    expect(sanitizeSportFormat({ kind: 'group_knockout', qualifiers: 'four' }).qualifiers).toBe(4)
    expect(sanitizeSportFormat({ kind: 'group_knockout', qualifiers: 3.7 }).qualifiers).toBe(4)
    expect(sanitizeSportFormat({ kind: 'group_knockout', qualifiers: 99 }).qualifiers).toBe(8)
    expect(sanitizeSportFormat({ kind: 'group_knockout', qualifiers: -2 }).qualifiers).toBe(0)
  })

  it('drops the knockout fields from a league', () => {
    expect(sanitizeSportFormat({ kind: 'league', qualifiers: 3, third_place: true })).toEqual({ kind: 'league' })
  })
})

describe('knockoutSize', () => {
  it('adds the seeded levels to the qualifiers', () => {
    expect(knockoutSize(teams, groupFormat)).toBe(4)
    expect(knockoutSize(teams.filter((t) => t.entry === 'group'), { qualifiers: 4 })).toBe(4)
    expect(knockoutSize(
      [{ id: 'a', level: 100, entry: 'knockout' }, { id: 'b', level: 200, entry: 'group' }],
      { qualifiers: 1 },
    )).toBe(2)
  })

  it('is null when the bracket does not add up', () => {
    expect(knockoutSize(teams, { qualifiers: 2 })).toBeNull()
    expect(knockoutSize(teams, { qualifiers: 5 })).toBeNull()
    expect(knockoutSize(teams, { qualifiers: 0 })).toBeNull()
  })

  it('is null when the group cannot supply the qualifiers', () => {
    const twoTeams = teams.slice(0, 2)
    expect(knockoutSize(twoTeams, { qualifiers: 4 })).toBeNull()
  })
})

describe('generateFixtures', () => {
  it('generates a round robin of every pair once for a league', () => {
    const rows = generateFixtures({
      sportId: 's1',
      teams: teams.map((team) => ({ ...team, entry: 'group' })),
      format: { kind: 'league' },
    })
    expect(rows).toHaveLength(10)
    const pairs = rows.map((row) => [row.home_team_id, row.away_team_id].sort().join(':'))
    expect(new Set(pairs).size).toBe(10)
    expect(pairs.every((pair) => pair.split(':')[0] !== pair.split(':')[1])).toBe(true)
  })

  it('puts the seeded level in the knockout and leaves it out of the group', () => {
    const rows = generateFixtures({ sportId: 's1', teams, format: groupFormat })
    const group = rows.filter((row) => row.stage === 'group')
    const semi = rows.filter((row) => row.stage === 'semi')

    // Four group teams play six matches, not ten: the fifth level is seeded straight into the semis.
    expect(group).toHaveLength(6)
    expect(group.some((row) => row.home_team_id === 't500' || row.away_team_id === 't500')).toBe(false)
    expect(semi).toHaveLength(2)
    expect(semi[0]).toMatchObject({ slot: 1, home_team_id: 't500', away_team_id: null })
    expect(rows.filter((row) => row.stage === 'final')).toHaveLength(1)
    expect(rows.filter((row) => row.stage === 'third')).toHaveLength(1)
  })

  it('omits the third-place match when the format says so', () => {
    const rows = generateFixtures({ sportId: 's1', teams, format: { ...groupFormat, third_place: false } })
    expect(rows.some((row) => row.stage === 'third')).toBe(false)
  })

  it('returns nothing for a placing sport, which has no fixtures', () => {
    expect(generateFixtures({ sportId: 's1', teams, format: { kind: 'placing' } })).toEqual([])
  })

  it('generates no knockout when the format does not add up', () => {
    const rows = generateFixtures({ sportId: 's1', teams, format: { qualifiers: 5 } })
    expect(rows.every((row) => row.stage === 'group')).toBe(true)
  })

  it('numbers slots from one inside each stage', () => {
    const rows = generateFixtures({ sportId: 's1', teams, format: groupFormat })
    for (const stage of ['group', 'semi', 'final', 'third']) {
      const slots = rows.filter((row) => row.stage === stage).map((row) => row.slot)
      expect(slots).toEqual(slots.map((_, index) => index + 1))
    }
  })
})

describe('applyResults', () => {
  const fixtures = generateFixtures({ sportId: 's1', teams, format: groupFormat })

  it('shows the group table while the knockout is still empty', () => {
    const result = applyResults({ teams, format: groupFormat, matches: fixtures })
    expect(result.complete).toBe(false)
    expect(result.placements).toEqual([])
    const semi = result.bracket.rounds.find((round) => round.stage === 'semi')
    expect(semi.matches[0]).toMatchObject({ home_team_id: 't500', away_team_id: null })
  })

  it('does not seed qualifiers from an incomplete group', () => {
    // Leave the first group match unplayed: five of six is not a final table.
    const partial = playGroup(fixtures).map((row, index) =>
      index === 0
        ? { ...row, home_score: null, away_score: null, status: 'scheduled' }
        : row,
    )
    const result = applyResults({ teams, format: groupFormat, matches: partial })
    const semi = result.bracket.rounds.find((round) => round.stage === 'semi')
    expect(semi.matches.map((match) => match.away_team_id)).toEqual([null, null])
  })

  it('pairs the seed with the lowest qualifier and the other two together', () => {
    const result = applyResults({ teams, format: groupFormat, matches: playGroup(fixtures) })
    const semi = result.bracket.rounds.find((round) => round.stage === 'semi')
    expect(semi.matches[0]).toMatchObject({ home_team_id: 't500', away_team_id: 't200' })
    expect(semi.matches[1]).toMatchObject({ home_team_id: 't300', away_team_id: 't400' })
    expect(result.standings.map((row) => row.team_id)).toEqual(['t300', 't400', 't200', 't100'])
  })

  it('fills the final and third-place match from the semi-finals', () => {
    const played = withResults(playGroup(fixtures), {
      'semi:1': { home_score: 1, away_score: 0 },
      'semi:2': { home_score: 2, away_score: 1 },
    })
    const changes = deriveBracket({ teams, format: groupFormat, matches: played })
    expect(changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stage: 'final', home_team_id: 't500', away_team_id: 't300' }),
        expect.objectContaining({ stage: 'third', home_team_id: 't200', away_team_id: 't400' }),
      ]),
    )
  })

  it('refuses to crown a level on a drawn final without penalties', () => {
    const played = withResults(
      withResults(playGroup(fixtures), {
        'semi:1': { home_score: 1, away_score: 0 },
        'semi:2': { home_score: 2, away_score: 1 },
        'third:1': { home_score: 3, away_score: 2 },
      }),
      { 'final:1': { home_score: 1, away_score: 1 } },
    )
    const result = applyResults({ teams, format: groupFormat, matches: played })
    expect(result.complete).toBe(false)
    expect(result.bracket.champion).toBeNull()
    expect(result.placements).toEqual([])
  })

  it('crowns the shootout winner and places the rest in order', () => {
    const played = withResults(
      withResults(playGroup(fixtures), {
        'semi:1': { home_score: 1, away_score: 0 },
        'semi:2': { home_score: 2, away_score: 1 },
        'third:1': { home_score: 3, away_score: 2 },
      }),
      { 'final:1': { home_score: 1, away_score: 1, home_pens: 4, away_pens: 3 } },
    )
    const result = applyResults({ teams, format: groupFormat, matches: played })
    expect(result.complete).toBe(true)
    expect(result.bracket.champion).toMatchObject({ id: 't500' })
    // 500 wins, 300 loses the final, 200 wins the third-place match, 400 loses it, 100 is group-only.
    expect(result.placements.map((row) => row.team_id)).toEqual(['t500', 't300', 't200', 't400', 't100'])
    expect(result.placements.at(-1)).toMatchObject({ team_id: 't100', place: 5 })
  })

  it('orders a league by its table once every match is played', () => {
    const leagueTeams = teams.map((team) => ({ ...team, entry: 'group' }))
    const rows = generateFixtures({ sportId: 's1', teams: leagueTeams, format: { kind: 'league' } })
    const played = rows.map((row, index) => ({
      ...row,
      home_score: index % 2 === 0 ? 1 : 0,
      away_score: 0,
      status: 'final',
    }))
    const result = applyResults({ teams: leagueTeams, format: { kind: 'league' }, matches: played })
    expect(result.complete).toBe(true)
    expect(result.placements).toHaveLength(5)
  })

  it('contributes a placing sport from its stored order and no fixtures', () => {
    const stored = [{ team_id: 't400', place: 1 }, { team_id: 't300', place: 2 }]
    const result = applyResults({ teams, format: { kind: 'placing' }, matches: [], placements: stored })
    expect(result.complete).toBe(true)
    expect(result.placements).toEqual([
      { team_id: 't400', level: 400, place: 1 },
      { team_id: 't300', level: 300, place: 2 },
    ])
  })
})

describe('deriveBracket', () => {
  it('is idempotent: the second run writes nothing', () => {
    const fixtures = generateFixtures({ sportId: 's1', teams, format: groupFormat }).map((row, index) => ({
      ...row,
      id: `m${index}`,
    }))
    const played = withResults(playGroup(fixtures), {
      'semi:1': { home_score: 1, away_score: 0 },
      'semi:2': { home_score: 2, away_score: 1 },
    })
    const first = deriveBracket({ teams, format: groupFormat, matches: played })
    expect(first.length).toBeGreaterThan(0)

    const merged = played.map((match) => {
      const change = first.find((row) => row.id === match.id)
      return change ? { ...match, ...change } : match
    })
    expect(deriveBracket({ teams, format: groupFormat, matches: merged })).toEqual([])
  })

  it('never clears a side it cannot fill', () => {
    const fixtures = generateFixtures({ sportId: 's1', teams, format: groupFormat })
    // Every knockout row starts empty except the seed; a run on an untouched group must change nothing.
    expect(deriveBracket({ teams, format: groupFormat, matches: fixtures })).toEqual([])
  })

  it('does nothing for a league or a placing sport', () => {
    expect(deriveBracket({ teams, format: { kind: 'league' }, matches: [] })).toEqual([])
    expect(deriveBracket({ teams, format: { kind: 'placing' }, matches: [] })).toEqual([])
  })
})

describe('describeFormat', () => {
  it('counts the group matches a real sport will play', () => {
    expect(describeFormat(groupFormat, teams)).toBe('6 group matches → semi-finals → final')
    expect(describeFormat({ kind: 'placing' })).toBe('Recorded finishing order')
  })

  it('says a bracket does not add up rather than pretending', () => {
    expect(describeFormat({ qualifiers: 5 }, teams)).toMatch(/does not add up/)
  })
})
