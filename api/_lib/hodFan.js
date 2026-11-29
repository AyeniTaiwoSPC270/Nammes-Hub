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

// ---------- Prediction shapes ----------
// A sport decides what its card asks for. Football, basketball, volleyball and scrabble are a scoreline;
// chess is win, draw or lose; ludo and athletics only have a winner. `winner` differs from `outcome` in
// exactly one way: it has no draw button, because those games cannot end level.
export const PREDICTION_KINDS = ['score', 'outcome', 'winner']

/** Unknown values fall back to the scoreline, which is the column default in the database. */
export function cleanPredictionKind(value) {
  return PREDICTION_KINDS.includes(value) ? value : 'score'
}

/** New sports start on the shape their game actually has; the admin can still pick another. */
export function defaultPredictionKind(slug) {
  if (slug === 'chess') return 'outcome'
  if (slug === 'ludo' || slug === 'athletics') return 'winner'
  return 'score'
}

export function allowsDraw(kind) {
  return cleanPredictionKind(kind) !== 'winner'
}

export const PICK_LABELS = { home: 'Home win', draw: 'Draw', away: 'Away win' }

/** The result a finished scoreline stands for, in the same words a pick is stored in. */
export function resultPick(homeScore, awayScore) {
  // `Number(null)` is 0, which would read an unplayed match as a draw.
  if (homeScore === null || homeScore === undefined || awayScore === null || awayScore === undefined) return null
  const home = Number(homeScore)
  const away = Number(awayScore)
  // Finite, not integer: a chess tie is 3.5-1.5 and still stands for a win. `Number(null)` is 0, so the
  // null check above has to come first, which it does.
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null
  if (home > away) return 'home'
  if (home < away) return 'away'
  return 'draw'
}

/**
 * The two optional answers. `extrasByMatch` is a Map of matchId to the Set of player ids who may be named
 * as first scorer; a match absent from it (or mapped to null) was not set up for extras, and anything sent
 * for it is ignored rather than stored off a stale page.
 */
function readExtras(entry, matchId, extrasByMatch) {
  const allowed = extrasByMatch instanceof Map ? extrasByMatch.get(matchId) : null
  if (!allowed) return { ok: true, value: {} }

  let firstScorerId = null
  if (entry.firstScorerId != null && entry.firstScorerId !== '') {
    if (!isUuid(entry.firstScorerId) || !allowed.has(entry.firstScorerId)) {
      return { ok: false, error: 'Pick a first scorer from this fixture\u2019s squads.' }
    }
    firstScorerId = entry.firstScorerId
  }
  return { ok: true, value: { firstScorerId, redCardPick: cleanRedCardPick(entry.redCardPick) } }
}

/**
 * A whole card at once. It is validated in full before anything is written: a half-saved batch is
 * worse than a refusal, because the student cannot tell which picks landed.
 *
 * `kindByMatch` is a Map (or object) of matchId to the sport's prediction shape. Without it every pick
 * is read as a scoreline, which is what a caller with no sport in hand can honestly assume.
 */
const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/**
 * An email alert opt-in. Lower-case the address so the same person subscribing twice from two keyboards is one
 * row, and refuse a subscription that asks for neither kind of alert rather than storing a dead one.
 */
export function validateSubscription({ editionId, email, potm, predictions } = {}) {
  if (!isUuid(editionId)) return { ok: false, error: 'That edition could not be read.' }
  const address = String(email ?? '').trim().toLowerCase()
  if (address.length > 120 || !EMAIL_SHAPE.test(address)) {
    return { ok: false, error: 'Enter a valid email address.' }
  }
  const wantsPotm = Boolean(potm)
  const wantsPredictions = Boolean(predictions)
  if (!wantsPotm && !wantsPredictions) {
    return { ok: false, error: 'Choose at least one kind of alert.' }
  }
  return { ok: true, value: { email: address, potm: wantsPotm, predictions: wantsPredictions } }
}

export const FIRST_SCORER_BONUS = 3
export const RED_CARD_BONUS = 1

/**
 * The card question's answer: true = a red card, false = none, null = not answered.
 *
 * Null is a real state, not a refusal: a student may leave the extra blank, and a blank must never make the
 * whole card invalid. Strings are accepted because a `<select>` has no booleans.
 */
export function cleanRedCardPick(value) {
  if (value === true || value === 'yes' || value === 'true') return true
  if (value === false || value === 'no' || value === 'false') return false
  return null
}

export function validatePredictions(list, kindByMatch = null, extrasByMatch = null) {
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

    const kind = cleanPredictionKind(
      kindByMatch instanceof Map ? kindByMatch.get(entry.matchId) : kindByMatch?.[entry.matchId],
    )
    if (kind !== 'score') {
      const pick = entry.pick
      if (!Object.hasOwn(PICK_LABELS, pick)) {
        return { ok: false, error: 'Pick a winner for this sport.' }
      }
      if (kind === 'winner' && pick === 'draw') {
        return { ok: false, error: 'This sport cannot end in a draw.' }
      }
      const extras = readExtras(entry, entry.matchId, extrasByMatch)
      if (!extras.ok) return extras
      rows.push({ matchId: entry.matchId, pick, ...extras.value })
      continue
    }

    const home = Number(entry.homeScore)
    const away = Number(entry.awayScore)
    if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0 || home > 99 || away > 99) {
      return { ok: false, error: 'Scores must be whole numbers from 0 to 99.' }
    }
    const extras = readExtras(entry, entry.matchId, extrasByMatch)
    if (!extras.ok) return extras
    rows.push({ matchId: entry.matchId, homeScore: home, awayScore: away, ...extras.value })
  }
  return { ok: true, value: rows }
}

/** A 64-hex device hash, as returned by the browser's SHA-256. */
export function isDeviceHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

// Mirrors `hod_prediction_points` in 20261129150000_hod_prediction_kind.sql, which is what the leaderboard
// scores with. The prediction page needs the same answer per row and cannot call a set-returning RPC for it,
// so the rule is written once in JS and pinned to the SQL by a test rather than left to drift. A sport with
// no scoreline pays the exact line for the right pick, because there is nothing closer to be right about.
// The document the organisers work from says 3 for the exact score and 1 for the right result.
export const PREDICTION_EXACT_POINTS = 3
export const PREDICTION_RESULT_POINTS = 1

export function predictionPoints(prediction, actual, kind = 'score') {
  // `Number(null)` is 0, so an unplayed match would read as a 0-0 draw and pay every draw pick. The absence
  // has to be checked before the conversion, not after it.
  const rawHome = actual?.homeScore ?? actual?.home_score
  const rawAway = actual?.awayScore ?? actual?.away_score
  const missing = (value) => value === null || value === undefined || value === ''
  const realHome = missing(rawHome) ? NaN : Number(rawHome)
  const realAway = missing(rawAway) ? NaN : Number(rawAway)

  if (cleanPredictionKind(kind) !== 'score') {
    const realPick = resultPick(realHome, realAway)
    const pick = prediction?.pick
    if (!realPick || !Object.hasOwn(PICK_LABELS, pick)) return null
    return pick === realPick ? PREDICTION_EXACT_POINTS : 0
  }

  const pickHome = Number(prediction?.homeScore ?? prediction?.home_score)
  const pickAway = Number(prediction?.awayScore ?? prediction?.away_score)
  // A prediction is a whole number (the card accepts nothing else); the recorded result may be fractional.
  if (![pickHome, pickAway].every((value) => Number.isInteger(value))) return null
  if (![realHome, realAway].every((value) => Number.isFinite(value))) return null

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
