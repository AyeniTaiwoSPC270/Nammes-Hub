// Pure standings arithmetic for HOD Games: the group/league table, the winner of one match, and the
// overall points table across sports.
//
// No `window`, no Supabase client, no Node built-ins. `src/` imports this directly, so the public page
// and the admin desk compute a table the same way. `hodFormat.js` imports it (never the reverse), which
// keeps the bracket and the standings from disagreeing about who qualified.

export const LEVELS = [100, 200, 300, 400, 500]

export const DEFAULT_PLACEMENT_POINTS = { 1: 5, 2: 3, 3: 1 }

const LEVEL_SET = new Set(LEVELS)

/**
 * The 1st/2nd/3rd points scale, bounded.
 *
 * Keys are integers 1-5 and values 0-20, so a hand-edited jsonb row cannot award a million points or
 * read a key the renderer does not ask for. Missing places fall back to the default for 1-3 and zero
 * above that, which is what "no points for fourth" means rather than an omission.
 */
export function sanitizePlacementPoints(input) {
  const source = input && typeof input === 'object' ? input : {}
  const points = {}
  for (const place of [1, 2, 3, 4, 5]) {
    const raw = source[place] ?? source[String(place)]
    const n = Number(raw)
    const fallback = DEFAULT_PLACEMENT_POINTS[place] ?? 0
    points[place] = raw === undefined || raw === null || !Number.isFinite(n)
      ? fallback
      : Math.max(0, Math.min(20, Math.round(n)))
  }
  return points
}

/** A match only counts once it is over and both sides have a score. */
export function isPlayed(match) {
  if (!match) return false
  if (match.status && match.status !== 'final') return false
  return Number.isFinite(match.home_score) && Number.isFinite(match.away_score)
}

/**
 * Who won, or `null` when nobody did — a draw in a group, or a level knockout tie with no shootout.
 * A knockout that is level and has no penalties must not advance a side: guessing here would put an
 * invented result in the record.
 */
export function matchWinner(match) {
  if (!isPlayed(match)) return null
  if (match.home_score > match.away_score) return 'home'
  if (match.home_score < match.away_score) return 'away'
  if (
    Number.isFinite(match.home_pens) &&
    Number.isFinite(match.away_pens) &&
    match.home_pens !== match.away_pens
  ) {
    return match.home_pens > match.away_pens ? 'home' : 'away'
  }
  return null
}

function emptyRow(team) {
  return {
    team_id: team.id,
    level: team.level,
    name: team.name || `${team.level} Level`,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
  }
}

/**
 * The group (or league) table.
 *
 * `rules` is the sport's own scale, from `hodPresets.matchRules` — football is 3/1/0, basketball 2/1,
 * chess 2/1/0 on match points, and volleyball pays a losing bonus point for a 2-3 set defeat. Omitting it
 * keeps the football scale, which is what every existing caller and test means by "the table".
 *
 * Ordering is total and stable: points, difference, for, then level ascending. Without the last key two
 * levels on identical records would swap places between requests, which would move a qualification line
 * and a bracket slot on refresh.
 */
export function groupTable({ teams = [], matches = [], rules } = {}) {
  const groupTeams = teams.filter((team) => (team.entry ?? 'group') === 'group')
  const rows = new Map(groupTeams.map((team) => [team.id, emptyRow(team)]))
  const winPoints = Number.isFinite(rules?.win) ? rules.win : 3
  const drawPoints = Number.isFinite(rules?.draw) ? rules.draw : 1
  const lossPoints = Number.isFinite(rules?.loss) ? rules.loss : 0
  const bonus = rules?.bonus ?? null

  // A losing point is paid on the sets won in *this* defeat, never the row's cumulative total: a level that
  // won 3-0 earlier has three sets in `gf`, and reading that would pay it a bonus for a 0-3 loss.
  const losingPoint = (setsFor) =>
    bonus && Number(setsFor) >= Number(bonus.minSetsFor) ? Number(bonus.points) || 0 : 0

  for (const match of matches) {
    if (match.stage !== 'group' || !isPlayed(match)) continue
    const home = rows.get(match.home_team_id)
    const away = rows.get(match.away_team_id)
    if (!home || !away) continue

    home.played += 1
    away.played += 1
    home.gf += Number(match.home_score)
    home.ga += Number(match.away_score)
    away.gf += Number(match.away_score)
    away.ga += Number(match.home_score)

    if (match.home_score > match.away_score) {
      home.won += 1
      away.lost += 1
      home.points += winPoints
      away.points += lossPoints + losingPoint(match.away_score)
    } else if (match.home_score < match.away_score) {
      away.won += 1
      home.lost += 1
      away.points += winPoints
      home.points += lossPoints + losingPoint(match.home_score)
    } else {
      home.drawn += 1
      away.drawn += 1
      home.points += drawPoints
      away.points += drawPoints
    }
  }

  return [...rows.values()]
    .map((row) => ({ ...row, gd: Math.round((row.gf - row.ga) * 10) / 10 }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.gd - a.gd ||
        b.gf - a.gf ||
        a.level - b.level,
    )
}

/**
 * The overall level table: placement points summed across sports, with medal counts for the tie-break.
 *
 * It takes placements rather than matches on purpose — a level's contribution to the cup is its
 * finishing position in each sport, whatever produced it (a final, a league table or a recorded order).
 *
 * `placementsBySport` is `{ [sportId]: [{ level, place }] }`. A level that did not place in a sport
 * simply adds nothing; there is no entry to invent.
 */
export function overallTable({ levels = LEVELS, sports = [], placementsBySport = {}, points } = {}) {
  const scale = sanitizePlacementPoints(points)
  const rows = new Map(
    levels.filter((level) => LEVEL_SET.has(Number(level))).map((level) => [
      Number(level),
      { level: Number(level), points: 0, golds: 0, silvers: 0, bronzes: 0 },
    ]),
  )

  for (const sport of sports) {
    const sportId = typeof sport === 'string' ? sport : sport.id
    const placements = placementsBySport[sportId] || []
    for (const placement of placements) {
      const row = rows.get(Number(placement.level))
      const place = Number(placement.place)
      if (!row || !Number.isInteger(place) || place < 1 || place > 5) continue
      row.points += scale[place] ?? 0
      if (place === 1) row.golds += 1
      if (place === 2) row.silvers += 1
      if (place === 3) row.bronzes += 1
    }
  }

  return [...rows.values()]
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.golds - a.golds ||
        b.silvers - a.silvers ||
        a.level - b.level,
    )
    .map((row, index) => ({ ...row, position: index + 1 }))
}

/** "400 Level" — a team's display name, with the level standing in when the admin left it blank. */
export function teamLabel(team) {
  if (!team) return 'TBD'
  return team.name || `${team.level} Level`
}

/** The short form a phone scorer reads: "400L". */
export function levelLabel(level) {
  return `${level}L`
}
