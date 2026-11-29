// Pure fixture and progression logic for HOD Games.
//
// No `window`, no Supabase client, no Node built-ins: `src/` imports this for the admin's generation
// preview and the desk's progression, so the browser and any future handler must agree. Standings and
// the winner of one match live in `hodStandings.js`; this module imports them and never the reverse.

import { groupTable, matchWinner, isPlayed } from './hodStandings.js'

export const FORMAT_KINDS = ['group_knockout', 'league', 'placing']

export const DEFAULT_SPORT_FORMAT = { kind: 'group_knockout', qualifiers: 4, third_place: true }

const KNOCKOUT_SIZES = [2, 4, 8]
const STAGE_ORDER = { group: 0, quarter: 1, semi: 2, final: 3, third: 4 }

/**
 * A sport's format, cleaned. The default is a four-team knockout fed by four qualifiers, which is the
 * ordinary year; a hand-edited jsonb row cannot introduce a kind the generators do not know.
 */
export function sanitizeSportFormat(input) {
  const source = input && typeof input === 'object' ? input : {}
  const kind = FORMAT_KINDS.includes(source.kind) ? source.kind : DEFAULT_SPORT_FORMAT.kind
  if (kind !== 'group_knockout') return { kind }

  const raw = Number(source.qualifiers)
  const qualifiers = Number.isInteger(raw) ? Math.max(0, Math.min(8, raw)) : DEFAULT_SPORT_FORMAT.qualifiers
  return {
    kind,
    qualifiers,
    third_place: source.third_place === undefined ? true : Boolean(source.third_place),
  }
}

/**
 * How many teams enter the knockout: the seeded levels (`entry = 'knockout'`) plus the group
 * qualifiers. Null when the format does not add up to 2, 4 or 8, which is the admin screen's cue to
 * refuse generation and say why rather than write a bracket with a bye nobody can explain.
 */
export function knockoutSize(teams = [], format) {
  const clean = sanitizeSportFormat(format)
  if (clean.kind !== 'group_knockout') return null
  const seeded = teams.filter((team) => team.entry === 'knockout')
  const group = teams.filter((team) => (team.entry ?? 'group') === 'group')
  const size = seeded.length + clean.qualifiers
  if (!KNOCKOUT_SIZES.includes(size)) return null
  // A bracket cannot be fed by qualifiers the group does not have, and two seeds cannot share a slot.
  if (clean.qualifiers > group.length) return null
  if (seeded.length > size) return null
  return size
}

/** The rounds a bracket of this size has, first to last. `K = 8` is quarters, semis, final. */
export function roundsFor(size) {
  if (size === 8) return ['quarter', 'semi', 'final']
  if (size === 4) return ['semi', 'final']
  if (size === 2) return ['final']
  return []
}

/** Every pair once, ordered by level so the fixture list reads the same way twice. */
function roundRobin(teams) {
  const sorted = [...teams].sort((a, b) => a.level - b.level)
  const pairs = []
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      pairs.push([sorted[i].id, sorted[j].id])
    }
  }
  return pairs
}

/**
 * Match rows for a sport, in `(stage, slot)` order.
 *
 * Knockout slots are left empty except for the seeded levels, which take the home side of the first
 * round in level order. Who they play is decided by `applyResults` once the group is complete: the
 * bracket is positions 1..K, and slot i is position i against position K+1-i, so the top seed meets the
 * lowest qualifier.
 */
export function generateFixtures({ sportId, teams = [], format } = {}) {
  const clean = sanitizeSportFormat(format)
  const rows = []
  let slot = 0

  if (clean.kind === 'league') {
    for (const [home, away] of roundRobin(teams)) {
      slot += 1
      rows.push({ sport_id: sportId, stage: 'group', slot, home_team_id: home, away_team_id: away, status: 'scheduled' })
    }
    return rows
  }

  if (clean.kind === 'placing') return rows

  const groupTeams = teams.filter((team) => (team.entry ?? 'group') === 'group')
  for (const [home, away] of roundRobin(groupTeams)) {
    slot += 1
    rows.push({ sport_id: sportId, stage: 'group', slot, home_team_id: home, away_team_id: away, status: 'scheduled' })
  }

  const size = knockoutSize(teams, clean)
  if (!size) return rows

  const seeded = teams
    .filter((team) => team.entry === 'knockout')
    .sort((a, b) => a.level - b.level)
    .map((team) => team.id)

  const rounds = roundsFor(size)
  rounds.forEach((stage, index) => {
    const count = size / 2 ** (index + 1)
    for (let i = 1; i <= count; i += 1) {
      const home = index === 0 ? seeded[i - 1] ?? null : null
      rows.push({ sport_id: sportId, stage, slot: i, home_team_id: home, away_team_id: null, status: 'scheduled' })
    }
  })

  // A third-place match needs two beaten semi-finalists, which a final-only bracket does not have.
  if (clean.third_place && size >= 4) {
    rows.push({ sport_id: sportId, stage: 'third', slot: 1, home_team_id: null, away_team_id: null, status: 'scheduled' })
  }

  return rows
}

function rowsByKey(matches) {
  const map = new Map()
  for (const match of matches) map.set(`${match.stage}:${match.slot}`, match)
  return map
}

function sideTeam(teamsById, id) {
  return id ? teamsById.get(id) ?? null : null
}

function viewOf(row, teamsById, homeId, awayId) {
  const base = row || {}
  const home = sideTeam(teamsById, homeId)
  const away = sideTeam(teamsById, awayId)
  return {
    ...base,
    home_team_id: homeId ?? null,
    away_team_id: awayId ?? null,
    home_team: home,
    away_team: away,
    winner: homeId && awayId ? matchWinner({ ...base, home_team_id: homeId, away_team_id: awayId }) : null,
    decided: Boolean(homeId && awayId && matchWinner({ ...base, home_team_id: homeId, away_team_id: awayId })),
  }
}

function winnerId(view) {
  if (!view || !view.winner) return null
  return view.winner === 'home' ? view.home_team_id : view.away_team_id
}

function loserId(view) {
  if (!view || !view.winner) return null
  return view.winner === 'home' ? view.away_team_id : view.home_team_id
}

/**
 * The bracket, derived from results. Qualification requires a complete group: a bracket filled from a
 * table with matches still to play would seed a level that could still be overtaken.
 */
function buildKnockout({ teams, format, matches, rules }) {
  const clean = sanitizeSportFormat(format)
  const size = knockoutSize(teams, clean)
  if (!size) return { rounds: [], third: null, champion: null, finalDecided: false, groupComplete: false }

  const teamsById = new Map(teams.map((team) => [team.id, team]))
  const groupTeams = teams.filter((team) => (team.entry ?? 'group') === 'group')
  const groupMatches = matches.filter((match) => match.stage === 'group')
  // The qualifiers must come from the same table the sport page shows, or basketball's 2/1 scale would
  // seed a level the page ranks fourth.
  const table = groupTable({ teams: groupTeams, matches: groupMatches, rules })
  const groupComplete = groupMatches.length > 0 && groupMatches.every(isPlayed)

  const seeded = teams
    .filter((team) => team.entry === 'knockout')
    .sort((a, b) => a.level - b.level)

  const positions = new Array(size).fill(null)
  seeded.slice(0, size).forEach((team, index) => {
    positions[index] = team.id
  })
  if (groupComplete) {
    table
      .slice(0, clean.qualifiers)
      .forEach((row, index) => {
        const position = seeded.length + index
        if (position < size) positions[position] = row.team_id
      })
  }

  const byKey = rowsByKey(matches)
  const rounds = []
  let previous = null

  roundsFor(size).forEach((stage, index) => {
    const count = size / 2 ** (index + 1)
    const views = []
    for (let slot = 1; slot <= count; slot += 1) {
      let homeId = null
      let awayId = null
      if (index === 0) {
        homeId = positions[slot - 1]
        awayId = positions[size - slot]
      } else {
        homeId = winnerId(previous?.[slot * 2 - 2])
        awayId = winnerId(previous?.[slot * 2 - 1])
      }
      views.push(viewOf(byKey.get(`${stage}:${slot}`), teamsById, homeId, awayId))
    }
    rounds.push({ stage, matches: views })
    previous = views
  })

  const final = rounds[rounds.length - 1]?.matches?.[0] ?? null
  let third = byKey.get('third:1') || null
  if (third) {
    const semis = rounds.find((round) => round.stage === 'semi')?.matches ?? []
    third = viewOf(third, teamsById, loserId(semis[0]), loserId(semis[1]))
  }

  const champion = final?.winner ? sideTeam(teamsById, winnerId(final)) : null
  return { rounds, third, champion, finalDecided: Boolean(final?.winner), groupComplete, table }
}

/**
 * An ordered team id list. Knockout order is final winner, final loser, third-match winner, then the
 * beaten third-place side, then the group-only levels by table position. It refuses to place anyone
 * until the final is decided: a mid-tournament "champion" would award points that later move.
 */
export function sportPlacements({ teams = [], format, matches = [], placements = [], rules } = {}) {
  const clean = sanitizeSportFormat(format)

  if (clean.kind === 'placing') {
    return [...placements]
      .filter((row) => Number.isInteger(Number(row.place)))
      .sort((a, b) => Number(a.place) - Number(b.place))
      .map((row) => row.team_id)
  }

  if (clean.kind === 'league') {
    const league = groupTable({
      teams: teams.map((team) => ({ ...team, entry: 'group' })),
      matches,
      rules,
    })
    const played = matches.length > 0 && matches.every(isPlayed)
    return played ? league.map((row) => row.team_id) : []
  }

  const { rounds, third, finalDecided } = buildKnockout({ teams, format: clean, matches, rules })
  if (!finalDecided) return []

  const final = rounds[rounds.length - 1].matches[0]
  const ordered = [winnerId(final), loserId(final)]
  if (third?.winner) ordered.push(winnerId(third), loserId(third))

  const placed = new Set(ordered.filter(Boolean))
  const groupTeams = teams.filter((team) => (team.entry ?? 'group') === 'group')
  const table = groupTable({ teams: groupTeams, matches, rules })
  for (const row of table) {
    if (!placed.has(row.team_id)) {
      ordered.push(row.team_id)
      placed.add(row.team_id)
    }
  }
  // Seeded levels have no group row, so append any that the final did not place (a semi-final loser).
  for (const team of teams) {
    if (!placed.has(team.id)) {
      ordered.push(team.id)
      placed.add(team.id)
    }
  }
  return ordered.filter(Boolean)
}

/** `[{ team_id, level, place }]` — the shape `overallTable` reads. */
export function placementRows({ teams = [], format, matches = [], placements = [], rules } = {}) {
  const teamsById = new Map(teams.map((team) => [team.id, team]))
  return sportPlacements({ teams, format, matches, placements, rules })
    .map((teamId, index) => {
      const team = teamsById.get(teamId)
      return team ? { team_id: teamId, level: team.level, place: index + 1 } : null
    })
    .filter(Boolean)
}

/**
 * Everything a screen needs for one sport: the group table, the bracket, the finishing order and
 * whether the sport is over. The public page only ever reads this; the desk calls `deriveBracket` to
 * write the half of it that lives in rows.
 */
export function applyResults({ teams = [], format, matches = [], placements = [], rules } = {}) {
  const clean = sanitizeSportFormat(format)

  if (clean.kind === 'placing') {
    const ordered = placementRows({ teams, format: clean, matches, placements, rules })
    return {
      standings: [],
      bracket: { rounds: [], third: null, champion: null },
      placements: ordered,
      complete: ordered.some((row) => row.place === 1),
    }
  }

  if (clean.kind === 'league') {
    const standings = groupTable({
      teams: teams.map((team) => ({ ...team, entry: 'group' })),
      matches,
      rules,
    })
    const complete = matches.length > 0 && matches.every(isPlayed)
    return {
      standings,
      bracket: { rounds: [], third: null, champion: null },
      placements: complete ? placementRows({ teams, format: clean, matches, placements, rules }) : [],
      complete,
    }
  }

  const knockout = buildKnockout({ teams, format: clean, matches, rules })
  return {
    standings: knockout.table ?? [],
    bracket: {
      rounds: knockout.rounds,
      third: knockout.third,
      champion: knockout.champion,
    },
    placements: placementRows({ teams, format: clean, matches, placements, rules }),
    complete: knockout.finalDecided,
  }
}

/**
 * The knockout rows whose participants have changed, ready to upsert. This is what the desk runs after
 * a save and what "Fill bracket" runs by hand, so it has to be idempotent: a second run returns [].
 *
 * A side is only ever written, never cleared. Two reasons: a group that is not finished derives no
 * qualifiers, and clearing would wipe the seeded levels the generator placed; and a failed RPC on a
 * phone should not leave a semi-final empty that was correctly filled a minute ago. A correction still
 * lands, because the winner changes and the derived id is non-null.
 */
export function deriveBracket({ teams = [], format, matches = [], rules } = {}) {
  const clean = sanitizeSportFormat(format)
  if (clean.kind !== 'group_knockout') return []

  const { rounds, third } = buildKnockout({ teams, format: clean, matches, rules })
  const byKey = rowsByKey(matches)
  const changed = []

  const inspect = (view) => {
    if (!view) return
    const row = byKey.get(`${view.stage}:${view.slot}`)
    if (!row) return
    const next = {}
    if (view.home_team_id && view.home_team_id !== row.home_team_id) next.home_team_id = view.home_team_id
    if (view.away_team_id && view.away_team_id !== row.away_team_id) next.away_team_id = view.away_team_id
    if (Object.keys(next).length > 0) changed.push({ id: row.id, stage: view.stage, slot: view.slot, ...next })
  }

  for (const round of rounds) {
    for (const view of round.matches) inspect({ ...view, stage: round.stage, slot: view.slot })
  }
  inspect({ ...third, stage: 'third', slot: 1 })

  return changed
}

/** The one-line format summary a sport page and the fixtures tab both show. */
export function describeFormat(format, teams = []) {
  const clean = sanitizeSportFormat(format)
  if (clean.kind === 'placing') return 'Recorded finishing order'
  if (clean.kind === 'league') return 'League — every level plays every other level once'
  // No teams yet is not a broken format; it is a sport that has not been set up.
  if (teams.length === 0) return 'Fixtures to be set'
  const size = knockoutSize(teams, clean)
  const groupTeams = teams.filter((team) => (team.entry ?? 'group') === 'group').length
  const groupMatches = (groupTeams * (groupTeams - 1)) / 2
  if (!size) return `Group stage of ${groupMatches} matches, then a knockout that does not add up`
  const rounds = roundsFor(size)
  const first = rounds[0]
  const label = first === 'quarter' ? 'quarter-finals' : first === 'semi' ? 'semi-finals' : 'the final'
  return `${groupMatches} group matches → ${label} → final`
}

/** Sorting helper for anything that shows matches in playing order. */
export function compareMatches(a, b) {
  return (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9) || a.slot - b.slot
}
