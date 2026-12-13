import { describe, expect, it } from 'vitest'
import { parseArgs, percentiles, planAnswer, summarise } from './quiz-load-drill.mjs'

describe('parseArgs', () => {
  it('reads the flags the drill documents', () => {
    const args = parseArgs(['--url', 'https://example.test', '--code', '123456', '--players', '70', '--confirm'])
    expect(args).toMatchObject({ url: 'https://example.test', code: '123456', players: 70, confirm: true })
  })

  it('defaults to 70 players without confirming a non-staging host', () => {
    const args = parseArgs([])
    expect(args.players).toBe(70)
    expect(args.confirm).toBe(false)
  })

  it('does not swallow the flag after a boolean', () => {
    const args = parseArgs(['--confirm', '--url', 'https://example.test'])
    expect(args.confirm).toBe(true)
    expect(args.url).toBe('https://example.test')
  })
})

describe('percentiles', () => {
  it('returns the value at each point', () => {
    expect(percentiles([1, 2, 3, 4, 5])).toEqual({ 50: 3, 95: 5, 99: 5 })
  })

  it('reports null when nothing was measured', () => {
    expect(percentiles([])).toEqual({ 50: null, 95: null, 99: null })
  })
})

describe('summarise', () => {
  it('excuses a tap that landed as the question closed', () => {
    const summary = summarise([
      { status: 200, ms: 100 },
      { status: 409, ms: 120, late: true },
    ])
    expect(summary.clientError).toBe(0)
    expect(summary.late).toBe(1)
    expect(summary.total).toBe(2)
  })

  it('still counts a 409 that is not a clock race', () => {
    const summary = summarise([{ status: 409, ms: 90 }])
    expect(summary.clientError).toBe(1)
    expect(summary.late).toBe(0)
  })

  it('counts throttling separately from failure', () => {
    const summary = summarise([{ status: 429, ms: 30 }, { status: 503, ms: 900 }])
    expect(summary.throttled).toBe(1)
    expect(summary.serverError).toBe(1)
    expect(summary.p95).toBe(900)
  })
})

describe('planAnswer', () => {
  it('taps one of the options a choice question showed', () => {
    expect(planAnswer({ type: 'multiple', options: ['a', 'b', 'c'], answered: false }, () => 0.99)).toEqual({ chosenIndex: 2 })
  })

  it('sends the shown order for an ordering question', () => {
    expect(planAnswer({ type: 'order', options: ['a', 'b', 'c'], answered: false })).toEqual({ order: [0, 1, 2] })
  })

  it('answers nothing once the server says the player already answered', () => {
    expect(planAnswer({ type: 'multiple', options: ['a'], answered: true })).toBeNull()
  })

  it('does not invent a payload for a typed or diagram question', () => {
    expect(planAnswer({ type: 'numeric', options: [], answered: false })).toBeNull()
    expect(planAnswer({ type: 'diagram', answered: false })).toBeNull()
  })
})
