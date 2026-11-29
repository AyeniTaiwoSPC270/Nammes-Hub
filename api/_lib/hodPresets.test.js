import { describe, expect, it } from 'vitest'
import { PREDICTION_KINDS } from './hodFan.js'
import {
  PRESETS,
  PRESET_SLUGS,
  cleanPreset,
  formatScore,
  matchRules,
  presetFor,
  representativeNoun,
  scoreLabel,
  segmentLabels,
  segmentTarget,
  segmentTotals,
  squadFields,
  squadNumber,
  startLabel,
  venuePlaceholder,
} from './hodPresets.js'

describe('sport presets', () => {
  it('has all ten sports the edition runs', () => {
    expect(PRESET_SLUGS.sort()).toEqual(
      ['athletics', 'basketball', 'chess', 'cod', 'efootball', 'fifa', 'football', 'ludo', 'scrabble', 'volleyball'].sort(),
    )
    for (const slug of PRESET_SLUGS) {
      expect(PRESETS[slug].slug).toBe(slug)
      expect(PRESETS[slug].label.length).toBeGreaterThan(1)
      expect(PRESETS[slug].icon.length).toBeGreaterThan(1)
    }
  })

  it('asks each sport a question it can actually answer', () => {
    // A scoreline card in a sport that records one number is a card nobody can fill in.
    for (const slug of PRESET_SLUGS) {
      expect(PREDICTION_KINDS).toContain(PRESETS[slug].prediction)
      if (PRESETS[slug].prediction === 'winner') expect(PRESETS[slug].draw).toBe(false)
    }
  })

  it('falls back to football rather than rendering a sport with no rules', () => {
    expect(cleanPreset('nonsense')).toBe('football')
    expect(cleanPreset(null)).toBe('football')
    expect(cleanPreset('chess')).toBe('chess')
    expect(presetFor('cod').label).toBe('Call of Duty')
  })

  it('uses each sport’s own points scale, not 3/1/0 everywhere', () => {
    expect(matchRules('football')).toMatchObject({ win: 3, draw: 1, loss: 0 })
    expect(matchRules('basketball')).toMatchObject({ win: 2, draw: 0, loss: 1, drawAllowed: false })
    expect(matchRules('chess')).toMatchObject({ win: 2, draw: 1, loss: 0 })
    // FIVB: a 2-3 defeat still pays a point.
    expect(matchRules('volleyball')).toMatchObject({ win: 3, draw: 0, loss: 0 })
    expect(matchRules('volleyball').bonus).toEqual({ minSetsFor: 2, points: 1 })
    expect(matchRules('athletics').win).toBe(0)
  })
})

describe('segmentTotals', () => {
  it('sums points for a points sport', () => {
    expect(
      segmentTotals('basketball', [
        { home: 18, away: 15 },
        { home: 22, away: 20 },
        { home: 14, away: 19 },
        { home: 21, away: 18 },
      ]),
    ).toEqual({ home: 75, away: 72 })
  })

  it('counts sets won for volleyball, not the set points', () => {
    // 25-23, 19-25, 25-22, 25-21 is a 3-1 win however many points were scored.
    const sets = [
      { home: 25, away: 23 },
      { home: 19, away: 25 },
      { home: 25, away: 22 },
      { home: 25, away: 21 },
    ]
    expect(segmentTotals('volleyball', sets)).toEqual({ home: 3, away: 1 })
  })

  it('counts map wins for a Call of Duty series', () => {
    const maps = [
      { home: 250, away: 180 },
      { home: 2, away: 6 },
      { home: 3, away: 1 },
    ]
    expect(segmentTotals('cod', maps)).toEqual({ home: 2, away: 1 })
  })

  it('adds half board points and rounds the float away', () => {
    const boards = [
      { home: 1, away: 0 },
      { home: 0.5, away: 0.5 },
      { home: 0.5, away: 0.5 },
      { home: 1, away: 0 },
      { home: 0, away: 1 },
    ]
    expect(segmentTotals('chess', boards)).toEqual({ home: 3, away: 2 })
  })

  it('skips a half-entered segment instead of reading it as a draw', () => {
    expect(segmentTotals('basketball', [{ home: 18, away: 15 }, { home: 22, away: null }])).toEqual({
      home: 18,
      away: 15,
    })
    expect(segmentTotals('basketball', [])).toBeNull()
    expect(segmentTotals('basketball', [{ home: '', away: '' }])).toBeNull()
  })
})

describe('score formatting', () => {
  it('keeps a half and drops a trailing zero', () => {
    expect(formatScore(3.5)).toBe('3.5')
    expect(formatScore('3.5')).toBe('3.5')
    expect(formatScore(3)).toBe('3')
    expect(formatScore(null)).toBe('–')
  })

  it('names the number the desk is asking for', () => {
    expect(scoreLabel('football')).toBe('Score')
    expect(scoreLabel('volleyball')).toBe('Sets won')
    expect(scoreLabel('cod')).toBe('Maps won')
    expect(scoreLabel('chess')).toBe('Board points')
    expect(scoreLabel('scrabble')).toBe('Score')
  })

  it('labels segments from the preset’, so the desk and the page say the same word', () => {
    expect(segmentLabels('basketball')).toEqual(['Quarter 1', 'Quarter 2', 'Quarter 3', 'Quarter 4'])
    expect(segmentLabels('chess', 3)).toEqual(['Board 1', 'Board 2', 'Board 3'])
    expect(segmentTarget('volleyball')).toBe(25)
    expect(segmentTarget('basketball')).toBeNull()
  })
})

describe('squad vocabulary', () => {
  it('gives each sport the squad columns it can actually fill', () => {
    expect(squadFields('football')).toMatchObject({ number: 'No.', role: 'Position', captain: true })
    expect(squadFields('chess')).toMatchObject({ number: 'Board', role: null, captain: false })
    expect(squadFields('scrabble')).toMatchObject({ number: null, role: null, captain: false })
    expect(squadFields('athletics').role).toBe('Event')
    expect(squadFields('cod').role).toBe('Role')
  })

  it('numbers a seat only where the sport numbers one', () => {
    expect(squadNumber('football', 7)).toBe('#7')
    expect(squadNumber('chess', 2)).toBe('Board 2')
    expect(squadNumber('scrabble', 2)).toBeNull()
    expect(squadNumber('football', null)).toBeNull()
  })

  it('counts the people a level fields in the sport’s own word', () => {
    expect(representativeNoun('football', 11)).toBe('players')
    expect(representativeNoun('chess', 5)).toBe('boards')
    expect(representativeNoun('scrabble', 1)).toBe('rep')
    expect(representativeNoun('athletics', 6)).toBe('athletes')
  })

  it('does not tell a board game it kicks off on a pitch', () => {
    expect(startLabel('football')).toBe('Kick-off')
    expect(startLabel('basketball')).toBe('Tip-off')
    expect(startLabel('chess')).toBe('Start')
    expect(venuePlaceholder('football')).toBe('Pitch A')
    expect(venuePlaceholder('chess')).toBe('Table 3')
  })
})
