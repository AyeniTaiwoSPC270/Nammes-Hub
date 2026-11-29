import { describe, expect, it } from 'vitest'
import {
  cleanWriteIn,
  isDeviceHash,
  normaliseWriteIn,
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

describe('isDeviceHash', () => {
  it('accepts only 64 lowercase hex characters', () => {
    expect(isDeviceHash('a'.repeat(64))).toBe(true)
    expect(isDeviceHash('A'.repeat(64))).toBe(false)
    expect(isDeviceHash('a'.repeat(63))).toBe(false)
    expect(isDeviceHash(undefined)).toBe(false)
  })
})
