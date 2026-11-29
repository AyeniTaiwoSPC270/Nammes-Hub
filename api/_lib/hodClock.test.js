import { describe, expect, it } from 'vitest'
import {
  clockConfig,
  clockState,
  formatClock,
  nextPeriodPatch,
  pausePatch,
  periodLabel,
  resetClockPatch,
  sanitizeClock,
  startPatch,
} from './hodClock.js'

const sport = { clock_periods: 2, clock_minutes: 45 }
const at = (iso) => new Date(iso).getTime()

const match = (patch = {}) => ({
  status: 'live',
  clock_period: 1,
  clock_offset_seconds: 0,
  clock_started_at: null,
  clock_running: false,
  clock_added_minutes: 0,
  ...patch,
})

describe('sanitizeClock', () => {
  it('reads a sport row and keeps zero periods as "no clock"', () => {
    expect(clockConfig({ clock_periods: 4, clock_minutes: 10 })).toEqual({ periods: 4, minutes: 10 })
    expect(clockConfig({ clock_periods: 0, clock_minutes: 0 })).toEqual({ periods: 0, minutes: 0 })
    expect(clockConfig(null)).toEqual({ periods: 0, minutes: 0 })
  })

  it('bounds the values a hand-edited row can carry', () => {
    expect(sanitizeClock({ periods: 99, minutes: 999 })).toEqual({ periods: 6, minutes: 120 })
    // A period count with no length is not a clock, so it settles to none rather than to 1:00 periods.
    expect(sanitizeClock({ periods: 2, minutes: 0 })).toEqual({ periods: 2, minutes: 45 })
    expect(sanitizeClock({ periods: 'x', minutes: 'y' })).toEqual({ periods: 0, minutes: 0 })
  })
})

describe('periodLabel', () => {
  it('names halves, quarters and plain periods', () => {
    expect(periodLabel(2, 2)).toBe('2nd half')
    expect(periodLabel(4, 3)).toBe('Q3')
    expect(periodLabel(3, 1)).toBe('Period 1')
    expect(periodLabel(0, 1)).toBe('')
  })
})

describe('formatClock', () => {
  it('pads the seconds and not the minutes', () => {
    expect(formatClock(65)).toBe('1:05')
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(-4)).toBe('0:00')
  })
})

describe('clockState', () => {
  it('reports no clock for a sport without one', () => {
    const state = clockState({ match: match(), sport: { clock_periods: 0, clock_minutes: 0 } })
    expect(state.enabled).toBe(false)
    expect(state.label).toBeNull()
    expect(state.minute).toBeNull()
  })

  it('shows nothing until the desk starts it', () => {
    const state = clockState({ match: match({ status: 'scheduled' }), sport, now: at('2026-11-30T10:00:00Z') })
    expect(state.phase).toBe('ready')
    expect(state.label).toBeNull()
    expect(state.periodLabel).toBe('1st half')
  })

  it('counts up while running', () => {
    const running = match({ clock_running: true, clock_started_at: '2026-11-30T10:00:00Z' })
    const state = clockState({ match: running, sport, now: at('2026-11-30T10:12:34Z') })
    expect(state.phase).toBe('running')
    expect(state.label).toBe('12:34')
    expect(state.minute).toBe(13)
    expect(state.remainingSeconds).toBe(45 * 60 - 12 * 60 - 34)
  })

  it('freezes at the banked offset once paused, however long the page is left open', () => {
    const paused = match({
      clock_running: false,
      clock_offset_seconds: 754,
      clock_started_at: null,
    })
    const later = clockState({ match: paused, sport, now: at('2026-11-30T18:00:00Z') })
    expect(later.phase).toBe('paused')
    expect(later.label).toBe('12:34')
    expect(later.shortLabel).toBe('12:34 · paused')
  })

  it('adds the announced stoppage to the display and holds the clock there', () => {
    const running = match({
      clock_running: true,
      clock_started_at: '2026-11-30T10:00:00Z',
      clock_added_minutes: 3,
    })
    const inStoppage = clockState({ match: running, sport, now: at('2026-11-30T10:46:10Z') })
    expect(inStoppage.label).toBe('46:10 +3')
    const longAfter = clockState({ match: running, sport, now: at('2026-11-30T12:00:00Z') })
    // 45:00 is regulation; +3 is the announced allowance, so it stops there rather than at 120:00.
    expect(longAfter.label).toBe('45:00 +3')
    expect(longAfter.elapsedSeconds).toBe(48 * 60)
  })

  it('reads full time on a final match wherever the desk left the clock', () => {
    const finished = match({ status: 'final', clock_running: true, clock_started_at: '2026-11-30T10:00:00Z' })
    const state = clockState({ match: finished, sport, now: at('2026-12-05T10:00:00Z') })
    expect(state.phase).toBe('final')
    expect(state.label).toBe('Full time')
  })

  it('survives a garbage timestamp without inventing minutes', () => {
    const broken = match({ clock_running: true, clock_started_at: 'not-a-date', clock_offset_seconds: 90 })
    const state = clockState({ match: broken, sport, now: Date.now() })
    expect(state.label).toBe('1:30')
    expect(state.phase).toBe('running')
  })
})

describe('clock transitions', () => {
  it('starts, pauses with the run banked, and resumes from the same offset', () => {
    const start = startPatch(match(), at('2026-11-30T10:00:00Z'))
    expect(start).toEqual({ clock_running: true, clock_started_at: '2026-11-30T10:00:00.000Z' })
    expect(startPatch({ clock_running: true })).toBeNull()

    const pause = pausePatch(match({ clock_running: true, clock_started_at: '2026-11-30T10:00:00Z' }), at('2026-11-30T10:10:30Z'))
    expect(pause).toEqual({ clock_running: false, clock_started_at: null, clock_offset_seconds: 630 })
    expect(pausePatch({ clock_running: false })).toBeNull()

    // Resuming never touches the banked time; the state adds the two.
    const resumed = clockState({
      match: match({ clock_running: true, clock_started_at: '2026-11-30T10:30:00Z', clock_offset_seconds: 630 }),
      sport,
      now: at('2026-11-30T10:30:30Z'),
    })
    expect(resumed.label).toBe('11:00')
  })

  it('advances to the next period at 0:00 and keeps the clock running', () => {
    const patch = nextPeriodPatch(
      match({ clock_period: 1, clock_offset_seconds: 2700, clock_running: true, clock_added_minutes: 2 }),
      sport,
      at('2026-11-30T10:50:00Z'),
    )
    expect(patch).toEqual({
      clock_period: 2,
      clock_offset_seconds: 0,
      clock_started_at: '2026-11-30T10:50:00.000Z',
      clock_running: true,
      clock_added_minutes: 0,
    })
  })

  it('refuses a period the sport does not have, and leaves a paused clock paused', () => {
    expect(nextPeriodPatch(match({ clock_period: 2 }), sport)).toBeNull()
    expect(nextPeriodPatch(match({ clock_period: 4 }), { clock_periods: 4, clock_minutes: 10 })).toBeNull()
    expect(nextPeriodPatch(match({ clock_period: 1, clock_running: false }), sport)).toMatchObject({
      clock_period: 2,
      clock_started_at: null,
      clock_running: false,
    })
  })

  it('resets to a stopped first period', () => {
    expect(resetClockPatch()).toEqual({
      clock_period: 1,
      clock_offset_seconds: 0,
      clock_started_at: null,
      clock_running: false,
      clock_added_minutes: 0,
    })
  })
})
