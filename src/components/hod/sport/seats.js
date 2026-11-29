// A seat's label.
//
// "Rep 1" is the honest fallback — a board whose player has not been entered yet is a real state, not a bug —
// but the roster is where the name lives (`hod_players`), so a seated player shows their own name. The page,
// the desk and the printed board all go through this, so a name edited on the Players page changes everywhere
// and a removed player leaves a numbered seat rather than a name nobody owns.

/**
 * `roster` is `{ home: [{ id, full_name }], away: [...] }` — the two teams' players for this match — or a
 * `Map` of player id to name. An id that is not in it is ignored on purpose: a seat pointing at another
 * level's player must not print that person's name.
 */
export function seatLabel(seat, roster, fallbackNoun = 'Rep') {
  if (!seat) return ''
  const name = findName(seat.playerId, roster, seat.side)
  if (name) return name
  const rep = Number(seat.rep)
  return `${fallbackNoun} ${Number.isInteger(rep) && rep > 0 ? rep : 1}`
}

function findName(playerId, roster, side) {
  if (!playerId || !roster) return null
  if (roster instanceof Map) return roster.get(playerId) || null
  // Only this side's roster: a home seat that names an away player is stale data, and printing that name
  // would put someone on a level they do not play for.
  const list = roster[side]
  if (!Array.isArray(list)) return null
  return list.find((player) => player?.id === playerId)?.full_name || null
}

/** The two teams' rosters keyed by side, which is the shape `seatLabel` and the desk both want. */
export function rosterBySide(home, away) {
  return { home: home?.players ?? [], away: away?.players ?? [] }
}

/** A seat's place as a word, for a ludo board: 1st, 2nd, 3rd, 4th. */
export function placeLabel(place) {
  const n = Number(place)
  if (!Number.isInteger(n) || n < 1 || n > 4) return '—'
  return ['1st', '2nd', '3rd', '4th'][n - 1]
}
