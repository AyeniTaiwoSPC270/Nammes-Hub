import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  cleanWriteIn,
  isBallotOpen,
  isDeviceHash,
  normaliseWriteIn,
  predictionPoints,
  resultPick,
  defaultPredictionKind,
  cleanPredictionKind,
  validateEntrant,
  validatePredictions,
  validateSubscription,
  validateVote,
  cleanRedCardPick,
  FIRST_SCORER_BONUS,
  RED_CARD_BONUS,
} from './hodFan.js'

const MATCH = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const NOMINEE = '33333333-3333-4333-8333-333333333333'

describe('write-in names', () => {
  it('keeps the display text readable', () => {
    expect(cleanWriteIn('  Eniola   Soyemi ')).toBe('Eniola Soyemi')
    expect(cleanWriteIn('O’Brien')).toBe('O’Brien')
  })

  it('folds case, spacing and punctuation for the tally', () => {
    expect(normaliseWriteIn('  Eniola   SOYEMI. ')).toBe('eniola soyemi')
    expect(normaliseWriteIn('O’Brien')).toBe('obrien')
    expect(normaliseWriteIn('Ada-obi')).toBe('adaobi')
  })
})

describe('validateVote', () => {
  it('accepts a nominee', () => {
    expect(validateVote({ nomineeId: NOMINEE })).toEqual({
      ok: true,
      value: { nomineeId: NOMINEE, writeIn: null },
    })
  })

  it('accepts a write-in and trims it', () => {
    expect(validateVote({ writeIn: '  Ada  ' })).toEqual({
      ok: true,
      value: { nomineeId: null, writeIn: 'Ada' },
    })
  })

  it('refuses both or neither', () => {
    expect(validateVote({ nomineeId: NOMINEE, writeIn: 'Ada' }).ok).toBe(false)
    expect(validateVote({}).ok).toBe(false)
    expect(validateVote(undefined).ok).toBe(false)
  })

  it('refuses a junk nominee id, a one-character name and a name that is only punctuation', () => {
    expect(validateVote({ nomineeId: 'nope' }).ok).toBe(false)
    expect(validateVote({ writeIn: 'A' }).ok).toBe(false)
    expect(validateVote({ writeIn: '!!!' }).ok).toBe(false)
  })

  it('refuses a name longer than the column allows', () => {
    expect(validateVote({ writeIn: 'x'.repeat(41) }).ok).toBe(false)
    expect(validateVote({ writeIn: 'x'.repeat(40) }).ok).toBe(true)
  })
})

describe('validateEntrant', () => {
  it('accepts a nickname and a real level', () => {
    expect(validateEntrant({ nickname: '  Ada ', level: '300' })).toEqual({
      ok: true,
      value: { nickname: 'Ada', level: 300 },
    })
  })

  it('bounds the nickname and rejects punctuation-only names', () => {
    expect(validateEntrant({ nickname: 'A', level: 300 }).ok).toBe(false)
    expect(validateEntrant({ nickname: 'x'.repeat(21), level: 300 }).ok).toBe(false)
    expect(validateEntrant({ nickname: '!!!', level: 300 }).ok).toBe(false)
  })

  it('rejects a level the schema does not have', () => {
    expect(validateEntrant({ nickname: 'Ada', level: 600 }).ok).toBe(false)
    expect(validateEntrant({ nickname: 'Ada' }).ok).toBe(false)
  })
})

describe('validatePredictions', () => {
  const pick = (matchId, homeScore, awayScore) => ({ matchId, homeScore, awayScore })

  it('accepts a card and normalises numeric strings', () => {
    const result = validatePredictions([pick(MATCH, '2', '1'), pick(OTHER, 0, 0)])
    expect(result).toEqual({
      ok: true,
      value: [
        { matchId: MATCH, homeScore: 2, awayScore: 1 },
        { matchId: OTHER, homeScore: 0, awayScore: 0 },
      ],
    })
  })

  it('refuses an empty batch, a duplicate fixture and a non-uuid', () => {
    expect(validatePredictions([]).ok).toBe(false)
    expect(validatePredictions([pick(MATCH, 1, 0), pick(MATCH, 2, 0)]).ok).toBe(false)
    expect(validatePredictions([pick('nope', 1, 0)]).ok).toBe(false)
  })

  it('refuses negative, fractional and over-large scores', () => {
    for (const [home, away] of [[-1, 0], [1.5, 0], [100, 0], ['x', 1]]) {
      expect(validatePredictions([pick(MATCH, home, away)]).ok, `${home}-${away}`).toBe(false)
    }
  })

  it('refuses more than thirty picks in one request', () => {
    const many = Array.from({ length: 31 }, (_, index) =>
      pick(`11111111-1111-4111-8111-8${String(index).padStart(11, '0')}`, 1, 0),
    )
    expect(validatePredictions(many).ok).toBe(false)
  })

  it('reads each fixture through its sport\u2019s shape', () => {
    const kinds = new Map([[MATCH, 'outcome'], [OTHER, 'winner']])
    const result = validatePredictions(
      [
        { matchId: MATCH, pick: 'draw' },
        { matchId: OTHER, pick: 'away' },
      ],
      kinds,
    )
    expect(result).toEqual({
      ok: true,
      value: [
        { matchId: MATCH, pick: 'draw' },
        { matchId: OTHER, pick: 'away' },
      ],
    })
  })

  it('refuses a winner pick in a sport with no draw', () => {
    const kinds = new Map([[MATCH, 'winner']])
    expect(validatePredictions([{ matchId: MATCH, pick: 'draw' }], kinds).ok).toBe(false)
    expect(validatePredictions([{ matchId: MATCH, pick: 'home' }], kinds).ok).toBe(true)
  })

  it('refuses a pick that is not home, draw or away, and a scoreline for an outcome sport', () => {
    const kinds = new Map([[MATCH, 'outcome']])
    expect(validatePredictions([{ matchId: MATCH, pick: 'win' }], kinds).ok).toBe(false)
    expect(validatePredictions([pick(MATCH, 2, 1)], kinds).ok).toBe(false)
  })
})

describe('predictionPoints', () => {
  const actual = { homeScore: 2, awayScore: 1 }

  it('pays 3 for the exact scoreline and 1 for the right result', () => {
    expect(predictionPoints({ homeScore: 2, awayScore: 1 }, actual)).toBe(3)
    expect(predictionPoints({ homeScore: 3, awayScore: 0 }, actual)).toBe(1)
    expect(predictionPoints({ homeScore: 1, awayScore: 0 }, actual)).toBe(1)
  })

  it('pays 1 for a correct draw and nothing for the wrong one', () => {
    expect(predictionPoints({ homeScore: 0, awayScore: 0 }, { homeScore: 1, awayScore: 1 })).toBe(1)
    expect(predictionPoints({ homeScore: 0, awayScore: 0 }, { homeScore: 2, awayScore: 0 })).toBe(0)
    expect(predictionPoints({ homeScore: 1, awayScore: 2 }, actual)).toBe(0)
  })

  it('reads snake_case rows straight out of the database', () => {
    expect(predictionPoints({ home_score: 2, away_score: 1 }, { home_score: 2, away_score: 1 })).toBe(3)
  })

  it('reads a fractional chess result instead of rounding it', () => {
    // 3.5-1.5 is a home win; casting it to smallint (4-2) would still be a home win, but a 2.5-2.5 draw
    // would become 3-2 a moment before it was graded.
    expect(resultPick(2.5, 2.5)).toBe('draw')
    expect(predictionPoints({ pick: 'draw' }, { homeScore: 2.5, awayScore: 2.5 }, 'outcome')).toBe(3)
  })

  it('returns null, not zero, when the match has no result yet', () => {
    expect(predictionPoints({ homeScore: 1, awayScore: 0 }, { homeScore: null, awayScore: null })).toBeNull()
  })

  it('pays full marks for the right pick and nothing for the wrong one in an outcome sport', () => {
    const drawn = { homeScore: 1, awayScore: 1 }
    expect(predictionPoints({ pick: 'draw' }, drawn, 'outcome')).toBe(3)
    expect(predictionPoints({ pick: 'home' }, drawn, 'outcome')).toBe(0)
    expect(predictionPoints({ pick: 'away' }, { homeScore: 0, awayScore: 2 }, 'winner')).toBe(3)
    expect(predictionPoints({ pick: 'home' }, { homeScore: 2, awayScore: 1 }, 'winner')).toBe(3)
    expect(predictionPoints({ pick: 'home' }, { homeScore: null, awayScore: null }, 'outcome')).toBeNull()
  })

  it('still agrees with the SQL that the leaderboard actually scores with', () => {
    const sql = readFileSync('supabase/migrations/20261129150000_hod_prediction_kind.sql', 'utf8')
    expect(sql).toContain('when pred_home = actual_home and pred_away = actual_away then 3')
    expect(sql).toContain('then 1')
    expect(sql).toContain('end then 3')
    expect(sql).toContain("when actual_home > actual_away then 'home'")
    // The leaderboard counts an exact by the same number the points use, or the column would read zero.
    expect(sql).toContain('filter (where scored.pts = 3)')
  })

  it('turns a finished scoreline into the pick that stands for it', () => {
    expect(resultPick(2, 1)).toBe('home')
    expect(resultPick(0, 3)).toBe('away')
    expect(resultPick(2, 2)).toBe('draw')
    expect(resultPick(null, null)).toBeNull()
  })

  it('gives a new sport the shape its game has', () => {
    expect(defaultPredictionKind('chess')).toBe('outcome')
    expect(defaultPredictionKind('ludo')).toBe('winner')
    expect(defaultPredictionKind('football')).toBe('score')
    expect(cleanPredictionKind('nonsense')).toBe('score')
  })
})

describe('isBallotOpen', () => {
  const now = new Date('2026-11-30T12:00:00Z').getTime()

  it('is open before the deadline and closed after it', () => {
    expect(isBallotOpen({ closes_at: '2026-11-30T18:00:00Z' }, now)).toBe(true)
    expect(isBallotOpen({ closes_at: '2026-11-30T11:59:00Z' }, now)).toBe(false)
  })

  it('is closed once revealed or missing', () => {
    expect(isBallotOpen({ closes_at: '2026-11-30T18:00:00Z', revealed_at: '2026-11-30T11:00:00Z' }, now)).toBe(false)
    expect(isBallotOpen(null, now)).toBe(false)
  })
})

describe('isDeviceHash', () => {
  it('accepts only 64 lowercase hex characters', () => {
    expect(isDeviceHash('a'.repeat(64))).toBe(true)
    expect(isDeviceHash('A'.repeat(64))).toBe(false)
    expect(isDeviceHash('a'.repeat(63))).toBe(false)
    expect(isDeviceHash(undefined)).toBe(false)
  })
})

describe('prediction extras', () => {
  const PLAYER = '44444444-4444-4444-8444-444444444444'
  const STRANGER = '55555555-5555-4555-8555-555555555555'
  const extras = () => new Map([[MATCH, new Set([PLAYER])]])

  it('accepts a first scorer from the fixture’s squads', () => {
    const result = validatePredictions(
      [{ matchId: MATCH, homeScore: 2, awayScore: 1, firstScorerId: PLAYER, redCardPick: 'yes' }],
      { [MATCH]: 'score' },
      extras(),
    )
    expect(result.ok).toBe(true)
    expect(result.value[0]).toMatchObject({ firstScorerId: PLAYER, redCardPick: true })
  })

  it('refuses a player who is not in this fixture', () => {
    const result = validatePredictions(
      [{ matchId: MATCH, homeScore: 2, awayScore: 1, firstScorerId: STRANGER }],
      { [MATCH]: 'score' },
      extras(),
    )
    expect(result.ok).toBe(false)
  })

  it('leaves an unanswered extra null rather than refusing the card', () => {
    const result = validatePredictions([{ matchId: MATCH, homeScore: 0, awayScore: 0 }], { [MATCH]: 'score' }, extras())
    expect(result.ok).toBe(true)
    expect(result.value[0]).toMatchObject({ firstScorerId: null, redCardPick: null })
  })

  it('ignores extras on a match that was not set up for them', () => {
    const result = validatePredictions(
      [{ matchId: MATCH, pick: 'home', firstScorerId: STRANGER, redCardPick: 'yes' }],
      { [MATCH]: 'outcome' },
      null,
    )
    expect(result.ok).toBe(true)
    expect(result.value[0]).toEqual({ matchId: MATCH, pick: 'home' })
  })

  it('reads the three card answers, and treats anything else as unanswered', () => {
    expect(cleanRedCardPick('yes')).toBe(true)
    expect(cleanRedCardPick('no')).toBe(false)
    expect(cleanRedCardPick(true)).toBe(true)
    expect(cleanRedCardPick('')).toBeNull()
    expect(cleanRedCardPick('maybe')).toBeNull()
  })

  it('keeps the bonus worth no more than the rules say', () => {
    expect(FIRST_SCORER_BONUS).toBe(3)
    expect(RED_CARD_BONUS).toBe(1)
  })
})

describe('email alert opt-in', () => {
  const EDITION = '66666666-6666-4666-8666-666666666666'

  it('lower-cases the address so one person is one row', () => {
    const result = validateSubscription({ editionId: EDITION, email: '  Ada@Example.COM ', potm: true })
    expect(result.ok).toBe(true)
    expect(result.value).toEqual({ email: 'ada@example.com', potm: true, predictions: false })
  })

  it('refuses an address it cannot mail', () => {
    for (const email of ['', 'ada', 'ada@', 'a b@example.com', 'ada@example']) {
      expect(validateSubscription({ editionId: EDITION, email, potm: true }).ok, email).toBe(false)
    }
  })

  it('refuses a subscription that asks for neither alert', () => {
    expect(validateSubscription({ editionId: EDITION, email: 'ada@example.com' }).ok).toBe(false)
  })

  it('refuses an edition that is not an id', () => {
    expect(validateSubscription({ editionId: 'x', email: 'ada@example.com', potm: true }).ok).toBe(false)
  })
})
