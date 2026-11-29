import { describe, expect, it } from 'vitest'
import { cleanPlayerStats, hasPlayerStats, playerStatFields, playerStatLine } from './hodPlayerStats.js'
import { PRESET_SLUGS } from './hodPresets.js'

describe('player stat fields', () => {
  it('gives a counted stat to every sport that has one', () => {
    expect(playerStatFields('football').map((field) => field.key)).toEqual(['goals', 'assists', 'yellow', 'red'])
    expect(playerStatFields('cod').map((field) => field.key)).toEqual(['kills', 'deaths'])
  })

  it('gives chess and ludo none: their result is the board, not a tally', () => {
    expect(playerStatFields('chess')).toEqual([])
    expect(playerStatFields('ludo')).toEqual([])
  })

  it('answers an unknown preset with nothing rather than football', () => {
    expect(playerStatFields('quidditch')).toEqual([])
    expect(playerStatFields(undefined)).toEqual([])
  })

  it('answers every preset, so a new sport is a visible decision rather than a crash', () => {
    for (const slug of PRESET_SLUGS) {
      expect(Array.isArray(playerStatFields(slug)), slug).toBe(true)
    }
  })
})

describe('cleanPlayerStats', () => {
  it('keeps the counted values and drops the rest', () => {
    expect(cleanPlayerStats({ goals: '2', assists: 1, rebounds: 9, junk: 3 }, 'football')).toEqual({
      goals: 2,
      assists: 1,
    })
  })

  it('drops zeroes and negatives, so an empty line is empty rather than a row of nils', () => {
    expect(cleanPlayerStats({ goals: 0, assists: -1, yellow: 'x' }, 'football')).toEqual({})
  })

  it('caps a tally at 99 instead of storing a typo', () => {
    expect(cleanPlayerStats({ goals: 4200 }, 'football')).toEqual({ goals: 99 })
  })

  it('rounds a decimal tally to a whole count', () => {
    expect(cleanPlayerStats({ points: 12.6 }, 'basketball')).toEqual({ points: 13 })
  })

  it('refuses a non-object', () => {
    expect(cleanPlayerStats('goals=2', 'football')).toEqual({})
    expect(cleanPlayerStats(['goals'], 'football')).toEqual({})
  })
})

describe('playerStatLine', () => {
  it('renders labelled entries in the sport’s order', () => {
    expect(playerStatLine({ red: 1, goals: 2 }, 'football')).toEqual([
      { key: 'goals', label: 'Goals', value: 2 },
      { key: 'red', label: 'Red cards', value: 1 },
    ])
  })

  it('reports an empty line as empty', () => {
    expect(hasPlayerStats({}, 'football')).toBe(false)
    expect(hasPlayerStats({ goals: 1 }, 'football')).toBe(true)
    expect(hasPlayerStats({ goals: 1 }, 'chess')).toBe(false)
  })
})
