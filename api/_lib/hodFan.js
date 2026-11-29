// Pure rules for the fan vote and the prediction league. No `window`, no Supabase, no Node built-ins:
// the same file is the server's boundary check and the browser's client-side guard, so a name that is
// too long is refused in both places for the same reason.

export const PREDICTION_LEVELS = [100, 200, 300, 400, 500]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MAX_PREDICTIONS = 30

export const isUuid = (value) => typeof value === 'string' && UUID_RE.test(value)

/** What the database stores: readable, trimmed, one space between words. */
export function cleanWriteIn(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * What the tally compares: case, spacing and punctuation folded out, so "Ada" and "ada." are one
 * name. The display value keeps its punctuation; only the key is folded.
 */
export function normaliseWriteIn(value) {
  return cleanWriteIn(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A vote is either a nominee or a write-in, never both and never neither — the same check the table
 * makes, but here so the reader gets a sentence instead of a constraint violation.
 */
export function validateVote(body) {
  const nomineeId = body?.nomineeId
  const rawWriteIn = typeof body?.writeIn === 'string' ? body.writeIn : ''
  const hasNominee = nomineeId !== undefined && nomineeId !== null && nomineeId !== ''
  const hasWriteIn = rawWriteIn.trim() !== ''

  if (hasNominee === hasWriteIn) {
    return { ok: false, error: 'Choose one player, or write in a name — not both.' }
  }
  if (hasNominee) {
    if (!isUuid(nomineeId)) return { ok: false, error: 'That player could not be read.' }
    return { ok: true, value: { nomineeId, writeIn: null } }
  }

  const writeIn = cleanWriteIn(rawWriteIn)
  const key = normaliseWriteIn(writeIn)
  if (key.length < 2) return { ok: false, error: 'Write in a player’s name.' }
  if (writeIn.length > 40) return { ok: false, error: 'Keep the written name to 40 characters.' }
  if (!/[\p{L}\p{N}]/u.test(key)) return { ok: false, error: 'Write in a player’s name.' }
  return { ok: true, value: { nomineeId: null, writeIn } }
}

/** Nickname and level, chosen once per device. The nickname is a leaderboard label, not an identity. */
export function validateEntrant(body) {
  const nickname = cleanWriteIn(body?.nickname)
  if (nickname.length < 2 || nickname.length > 20) {
    return { ok: false, error: 'Choose a nickname of 2 to 20 characters.' }
  }
  if (!/[\p{L}\p{N}]/u.test(nickname)) {
    return { ok: false, error: 'A nickname needs at least one letter or number.' }
  }
  const level = Number(body?.level)
  if (!PREDICTION_LEVELS.includes(level)) {
    return { ok: false, error: 'Choose your level.' }
  }
  return { ok: true, value: { nickname, level } }
}

/**
 * A whole card at once. It is validated in full before anything is written: a half-saved batch is
 * worse than a refusal, because the student cannot tell which picks landed.
 */
export function validatePredictions(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return { ok: false, error: 'Enter at least one prediction.' }
  }
  if (list.length > MAX_PREDICTIONS) {
    return { ok: false, error: `Save at most ${MAX_PREDICTIONS} predictions at a time.` }
  }

  const seen = new Set()
  const rows = []
  for (const entry of list) {
    if (!isUuid(entry?.matchId)) return { ok: false, error: 'A fixture could not be read.' }
    if (seen.has(entry.matchId)) return { ok: false, error: 'That fixture appears twice.' }
    seen.add(entry.matchId)

    const home = Number(entry.homeScore)
    const away = Number(entry.awayScore)
    if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0 || home > 99 || away > 99) {
      return { ok: false, error: 'Scores must be whole numbers from 0 to 99.' }
    }
    rows.push({ matchId: entry.matchId, homeScore: home, awayScore: away })
  }
  return { ok: true, value: rows }
}

/** A 64-hex device hash, as returned by the browser's SHA-256. */
export function isDeviceHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

// Mirrors `hod_prediction_points` in 20261129130000_hod_fan_engagement.sql, which is what the leaderboard
// scores with. The prediction page needs the same answer per row and cannot call a set-returning RPC for it,
// so the rule is written once in JS and pinned to the SQL by a test rather than left to drift.
export const PREDICTION_EXACT_POINTS = 5
export const PREDICTION_RESULT_POINTS = 2

export function predictionPoints(prediction, actual) {
  const pickHome = Number(prediction?.homeScore ?? prediction?.home_score)
  const pickAway = Number(prediction?.awayScore ?? prediction?.away_score)
  const realHome = Number(actual?.homeScore ?? actual?.home_score)
  const realAway = Number(actual?.awayScore ?? actual?.away_score)
  const all = [pickHome, pickAway, realHome, realAway]
  if (!all.every((value) => Number.isInteger(value))) return null

  if (pickHome === realHome && pickAway === realAway) return PREDICTION_EXACT_POINTS
  if (Math.sign(pickHome - pickAway) === Math.sign(realHome - realAway)) return PREDICTION_RESULT_POINTS
  return 0
}

/** A ballot is open when it exists, has not been revealed and its deadline is still ahead. */
export function isBallotOpen(ballot, now = Date.now()) {
  if (!ballot || ballot.revealed_at) return false
  const closes = new Date(ballot.closes_at).getTime()
  return Number.isFinite(closes) && closes > now
}
