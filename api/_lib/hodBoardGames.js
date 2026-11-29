// Ludo and scrabble score differently from every other sport in the edition, and the page and the desk must
// agree about it.
//
// Ludo is a finishing order: 1st earns 4 points, 2nd 3, 3rd 2, 4th 1, and a level's total is the sum of its
// reps' points across a game. Scrabble is a raw score per rep and a level's total is the sum. Neither is
// "home 3, away 2" entered by hand, which is what the desk used to record. `seats` is that detail; `home`/
// `away` stay the derived level totals so the table, the share card and the bracket need know nothing about it.
//
// Pure: no `window`, no Supabase client, no Node built-ins. The desk and the public page both import it.

/** The points a finishing place is worth. Outside 1-4 there is no place, so no points. */
export function rankPoints(place) {
  const n = Number(place)
  if (!Number.isInteger(n) || n < 1 || n > 4) return 0
  return 5 - n
}

const SIDES = new Set(['home', 'away'])

function recordedNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * One seat for one side. `cleanSeats` is the single judge of what a storable seat is, so a hand-edited row, the
 * desk and the page cannot disagree.
 *
 * `roster` is that side's players from `hod_players`; `playerId` is kept only when it names one of them, because
 * a seat that points at another level's player would print a name the roster does not own. It is dropped, not
 * repaired: a numbered seat is a real state (a rep not yet entered), a wrong name is not.
 */
export function cleanSeats(input, { reps = 2, roster = {} } = {}) {
  const cap = Math.max(1, Math.min(15, Math.round(Number(reps)) || 1)) * 2
  const rows = Array.isArray(input) ? input.slice(0, cap) : []
  const cleaned = []

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const side = row.side === 'away' ? 'away' : row.side === 'home' ? 'home' : null
    if (!side) continue
    const rep = Math.round(Number(row.rep))
    if (!Number.isInteger(rep) || rep < 1 || rep > Math.max(1, Math.round(Number(reps)) || 1)) continue

    const seat = { side, rep }
    // The desk has player rows to hand and a test has ids; both are the same roster.
    const ids = (Array.isArray(roster?.[side]) ? roster[side] : []).map((player) =>
      typeof player === 'string' ? player : player?.id,
    )
    if (typeof row.playerId === 'string' && ids.includes(row.playerId)) seat.playerId = row.playerId

    const place = Math.round(Number(row.place))
    if (Number.isInteger(place) && place >= 1 && place <= 4) seat.place = place

    const score = recordedNumber(row.score)
    if (score !== null) seat.score = score

    // A seat with neither a place nor a score is an empty box, not a 0.
    if (seat.place === undefined && seat.score === undefined) continue
    cleaned.push(seat)
  }

  return cleaned
}

/**
 * The level totals a segment's seats add up to, or null when the game is not complete enough to score.
 *
 * Scrabble sums `score`; ludo sums `rankPoints(place)`. Both need at least one seated rep on each side: a game
 * with only home recorded is half-entered, and posting it as "home 4, away 0" would be inventing a win.
 */
export function seatsToTotals(seats, presetSlug) {
  const rows = Array.isArray(seats) ? seats : []
  if (rows.length === 0) return null
  const scorer = presetSlug === 'ludo' ? (seat) => rankPoints(seat.place) : (seat) => recordedNumber(seat.score)

  let home = 0
  let away = 0
  let hasHome = false
  let hasAway = false

  for (const seat of rows) {
    if (!seat || !SIDES.has(seat.side)) continue
    const value = scorer(seat)
    if (value === null || value === undefined) continue
    if (seat.side === 'home') {
      home += value
      hasHome = true
    } else {
      away += value
      hasAway = true
    }
  }

  if (!hasHome || !hasAway) return null
  return { home: Math.round(home * 10) / 10, away: Math.round(away * 10) / 10 }
}

/** A level's scrabble total: the sum of its reps' scores, independent of the other level. */
export function scrabbleTotals(seats) {
  const rows = Array.isArray(seats) ? seats : []
  let home = 0
  let away = 0
  let hasHome = false
  let hasAway = false
  for (const seat of rows) {
    if (!seat || !SIDES.has(seat.side)) continue
    const score = recordedNumber(seat.score)
    if (score === null) continue
    if (seat.side === 'home') {
      home += score
      hasHome = true
    } else {
      away += score
      hasAway = true
    }
  }
  return {
    home: hasHome ? Math.round(home * 10) / 10 : null,
    away: hasAway ? Math.round(away * 10) / 10 : null,
  }
}

/**
 * Seats ordered for display: home reps first, then away, each by rep number. A ludo board reads clockwise, so
 * the caller passes its own order; this is only the stable default.
 */
export function seatOrder(seats) {
  const rows = Array.isArray(seats) ? seats : []
  const side = (seat) => (seat?.side === 'away' ? 1 : 0)
  return [...rows].sort((a, b) => side(a) - side(b) || Number(a?.rep ?? 0) - Number(b?.rep ?? 0))
}
