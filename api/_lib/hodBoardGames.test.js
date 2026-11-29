import { describe, expect, it } from 'vitest'
import { boardSeason, cleanSeats, rankPoints, scrabbleTotals, seatOrder, seatsToTotals } from './hodBoardGames.js'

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

describe('boardSeason', () => {
  const A = 'team-a'
  const B = 'team-b'
  const C = 'team-c'
  const D = 'team-d'

  const ludoGame = (id, order) => ({
    id,
    seats: order.map((teamId, index) => ({ team_id: teamId, place: index + 1 })),
  })

  it('sums the rank points of a four-level ludo table', () => {
    const season = boardSeason([ludoGame('g1', [A, B, C, D])], 'ludo')
    expect(season.games).toBe(1)
    expect(season.rows.map((row) => [row.teamId, row.points, row.place])).toEqual([
      [A, 4, 1],
      [B, 3, 2],
      [C, 2, 3],
      [D, 1, 4],
    ])
  })

  it('accumulates across games and ranks on the total', () => {
    const season = boardSeason([ludoGame('g1', [A, B, C, D]), ludoGame('g2', [B, A, D, C])], 'ludo')
    expect(season.games).toBe(2)
    expect(season.rows[0]).toMatchObject({ teamId: A, points: 7, played: 2, firsts: 1 })
    expect(season.rows[1]).toMatchObject({ teamId: B, points: 7, played: 2, firsts: 1 })
    expect(season.rows[2]).toMatchObject({ teamId: C, points: 3 })
  })

  it('sums scrabble scores instead of places', () => {
    const game = {
      id: 'g1',
      seats: [
        { team_id: A, score: 120 },
        { team_id: B, score: 98.5 },
        { team_id: C, score: 140 },
        { team_id: D, score: 60 },
      ],
    }
    const season = boardSeason([game], 'scrabble')
    expect(season.rows.map((row) => [row.teamId, row.points])).toEqual([
      [C, 140],
      [A, 120],
      [B, 98.5],
      [D, 60],
    ])
  })

  it('ignores a half-entered table rather than inventing a result', () => {
    const game = { id: 'g1', seats: [{ team_id: A, place: 1 }, { team_id: B, place: 2 }] }
    expect(boardSeason([game], 'ludo')).toEqual({ games: 0, rows: [], placements: [] })
  })

  it('exports placements in the shape the overall table reads', () => {
    const season = boardSeason([ludoGame('g1', [C, A, D, B])], 'ludo')
    expect(season.placements).toEqual([
      { team_id: C, place: 1 },
      { team_id: A, place: 2 },
      { team_id: D, place: 3 },
      { team_id: B, place: 4 },
    ])
  })
})
