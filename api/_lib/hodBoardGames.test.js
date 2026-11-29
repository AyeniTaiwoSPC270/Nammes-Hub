import { describe, expect, it } from 'vitest'
import { cleanSeats, rankPoints, scrabbleTotals, seatOrder, seatsToTotals } from './hodBoardGames.js'

describe('rankPoints', () => {
  it('pays 4/3/2/1 for 1st to 4th', () => {
    expect([1, 2, 3, 4].map(rankPoints)).toEqual([4, 3, 2, 1])
  })

  it('pays nothing for a place that does not exist', () => {
    expect(rankPoints(0)).toBe(0)
    expect(rankPoints(5)).toBe(0)
    expect(rankPoints(null)).toBe(0)
    expect(rankPoints('second')).toBe(0)
  })
})

describe('seatsToTotals', () => {
  const ludoSeats = [
    { side: 'home', rep: 1, place: 1 },
    { side: 'home', rep: 2, place: 4 },
    { side: 'away', rep: 1, place: 2 },
    { side: 'away', rep: 2, place: 3 },
  ]

  it('sums rank points per level for ludo', () => {
    // Home takes 1st and 4th (4 + 1), away takes 2nd and 3rd (3 + 2).
    expect(seatsToTotals(ludoSeats, 'ludo')).toEqual({ home: 5, away: 5 })
  })

  it('sums raw scores per level for scrabble', () => {
    const seats = [
      { side: 'home', rep: 1, score: 312 },
      { side: 'home', rep: 2, score: 288 },
      { side: 'away', rep: 1, score: 340 },
      { side: 'away', rep: 2, score: 250 },
    ]
    expect(seatsToTotals(seats, 'scrabble')).toEqual({ home: 600, away: 590 })
  })

  it('skips a half-entered game instead of reading it as a win', () => {
    // Only home has played; calling this 4-0 would invent a result.
    expect(seatsToTotals([{ side: 'home', rep: 1, place: 1 }], 'ludo')).toBeNull()
    expect(seatsToTotals([], 'ludo')).toBeNull()
  })

  it('does not count a seat with no score, even when the side has another', () => {
    const seats = [
      { side: 'home', rep: 1, score: 100 },
      { side: 'home', rep: 2 },
      { side: 'away', rep: 1, score: 90 },
    ]
    expect(seatsToTotals(seats, 'scrabble')).toEqual({ home: 100, away: 90 })
  })
})

describe('cleanSeats', () => {
  const roster = { home: ['h1', 'h2'], away: ['a1', 'a2'] }

  it('keeps a named player only when the roster owns the id', () => {
    const cleaned = cleanSeats(
      [
        { side: 'home', rep: 1, playerId: 'h1', score: 10 },
        { side: 'away', rep: 1, playerId: 'h2', score: 12 },
      ],
      { reps: 2, roster },
    )
    expect(cleaned[0].playerId).toBe('h1')
    // h2 is home's player, so an away seat naming them is dropped rather than printed under the wrong level.
    expect(cleaned[1].playerId).toBeUndefined()
  })

  it('drops unknown sides, out-of-range reps and empty seats', () => {
    const cleaned = cleanSeats(
      [
        { side: 'middle', rep: 1, score: 5 },
        { side: 'home', rep: 3, score: 5 },
        { side: 'home', rep: 1 },
        { side: 'away', rep: 2, place: 7 },
        null,
      ],
      { reps: 2, roster },
    )
    expect(cleaned).toEqual([])
  })

  it('caps a two-rep sport at four seats', () => {
    const rows = Array.from({ length: 6 }, (_, index) => ({ side: 'home', rep: 1, score: index }))
    expect(cleanSeats(rows, { reps: 2, roster }).length).toBe(4)
  })

  it('drops a negative score rather than storing it', () => {
    expect(cleanSeats([{ side: 'home', rep: 1, score: -5 }], { reps: 2, roster })).toEqual([])
  })
})

describe('scrabbleTotals', () => {
  it('totals each level independently, so a level that has not played reads null', () => {
    expect(scrabbleTotals([{ side: 'home', rep: 1, score: 40 }])).toEqual({ home: 40, away: null })
  })
})

describe('seatOrder', () => {
  it('lists home before away and reps in order', () => {
    const ordered = seatOrder([
      { side: 'away', rep: 2 },
      { side: 'home', rep: 2 },
      { side: 'away', rep: 1 },
      { side: 'home', rep: 1 },
    ])
    expect(ordered.map((seat) => `${seat.side}${seat.rep}`)).toEqual(['home1', 'home2', 'away1', 'away2'])
  })
})
