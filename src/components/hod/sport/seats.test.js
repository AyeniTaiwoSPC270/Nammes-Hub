import { describe, expect, it } from 'vitest'
import { placeLabel, rosterBySide, seatLabel } from './seats'

const roster = {
  home: [
    { id: 'h1', full_name: 'Amaka Obi' },
    { id: 'h2', full_name: 'Bola Ade' },
  ],
  away: [{ id: 'a1', full_name: 'Chidi Eze' }],
}

describe('seatLabel', () => {
  it('shows the roster name for a seated player', () => {
    expect(seatLabel({ side: 'home', rep: 1, playerId: 'h1' }, roster)).toBe('Amaka Obi')
  })

  it('falls back to the rep number when the seat is unnamed', () => {
    expect(seatLabel({ side: 'home', rep: 2 }, roster)).toBe('Rep 2')
  })

  it('does not print a name the roster does not own', () => {
    // A stale id from a player who has left the squad, or another level's player.
    expect(seatLabel({ side: 'home', rep: 1, playerId: 'gone' }, roster)).toBe('Rep 1')
    // An away player named on a home seat is the same stale-id case.
    expect(seatLabel({ side: 'home', rep: 1, playerId: 'a1' }, roster)).toBe('Rep 1')
    expect(seatLabel({ side: 'away', rep: 1, playerId: 'a1' }, roster)).toBe('Chidi Eze')
  })

  it('uses the sport’s own word for a seat', () => {
    expect(seatLabel({ rep: 3 }, roster, 'Board')).toBe('Board 3')
  })
})

describe('rosterBySide', () => {
  it('reads players off the two teams', () => {
    const home = { players: [{ id: 'h1', full_name: 'Amaka Obi' }] }
    expect(rosterBySide(home, null)).toEqual({ home: [{ id: 'h1', full_name: 'Amaka Obi' }], away: [] })
  })
})

describe('placeLabel', () => {
  it('prints an ordinal for 1 to 4 and a dash otherwise', () => {
    expect([1, 2, 3, 4].map(placeLabel)).toEqual(['1st', '2nd', '3rd', '4th'])
    expect(placeLabel(null)).toBe('—')
    expect(placeLabel(5)).toBe('—')
  })
})
