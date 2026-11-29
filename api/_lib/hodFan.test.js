import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  cleanWriteIn,
  isBallotOpen,
  isDeviceHash,
  normaliseWriteIn,
  predictionPoints,
  validateEntrant,
  validatePredictions,
  validateVote,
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
})

describe('predictionPoints', () => {
  const actual = { homeScore: 2, awayScore: 1 }

  it('pays 5 for the exact scoreline and 2 for the right result', () => {
    expect(predictionPoints({ homeScore: 2, awayScore: 1 }, actual)).toBe(5)
    expect(predictionPoints({ homeScore: 3, awayScore: 0 }, actual)).toBe(2)
    expect(predictionPoints({ homeScore: 1, awayScore: 0 }, actual)).toBe(2)
  })

  it('pays 2 for a correct draw and nothing for the wrong one', () => {
    expect(predictionPoints({ homeScore: 0, awayScore: 0 }, { homeScore: 1, awayScore: 1 })).toBe(2)
    expect(predictionPoints({ homeScore: 0, awayScore: 0 }, { homeScore: 2, awayScore: 0 })).toBe(0)
    expect(predictionPoints({ homeScore: 1, awayScore: 2 }, actual)).toBe(0)
  })

  it('reads snake_case rows straight out of the database', () => {
    expect(predictionPoints({ home_score: 2, away_score: 1 }, { home_score: 2, away_score: 1 })).toBe(5)
  })

  it('returns null, not zero, when the match has no result yet', () => {
    expect(predictionPoints({ homeScore: 1, awayScore: 0 }, { homeScore: null, awayScore: null })).toBeNull()
  })

  it('still agrees with the SQL that the leaderboard actually scores with', () => {
    const sql = readFileSync('supabase/migrations/20261129130000_hod_fan_engagement.sql', 'utf8')
    expect(sql).toContain('when pred_home = actual_home and pred_away = actual_away then 5')
    expect(sql).toContain('then 2')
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
