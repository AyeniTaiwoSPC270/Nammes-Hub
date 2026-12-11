import { describe, expect, it } from 'vitest'
import {
  dayKeyOf,
  daysLeft,
  deadlineLine,
  formatDeadline,
  isOpen,
  opportunityPath,
  remainingLabel,
  todayKey,
} from './opportunityDeadline.js'

describe('todayKey', () => {
  it('reads the Lagos calendar day, not the host clock', () => {
    // 23:30 UTC on 31 December is already 00:30 on 1 January in Lagos (UTC+1).
    expect(todayKey(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })

  it('keeps a late-evening Lagos instant on the same day', () => {
    // 22:59 UTC is 23:59 Lagos, still the 11th.
    expect(todayKey(new Date('2026-12-11T22:59:00Z'))).toBe('2026-12-11')
  })
})

describe('dayKeyOf', () => {
  it('takes only the calendar day of a timestamp', () => {
    expect(dayKeyOf('2026-12-31T23:00:00+01:00')).toBe('2026-12-31')
  })

  it('rejects anything that is not a day', () => {
    expect(dayKeyOf('31 December 2026')).toBeNull()
    expect(dayKeyOf('')).toBeNull()
    expect(dayKeyOf('2026-13-01')).toBeNull()
  })
})

describe('daysLeft', () => {
  it('counts a month and a year boundary exactly', () => {
    expect(daysLeft('2026-12-31', '2026-12-11')).toBe(20)
    expect(daysLeft('2027-01-01', '2026-12-31')).toBe(1)
  })

  it('handles a leap day', () => {
    expect(daysLeft('2028-03-01', '2028-02-28')).toBe(2)
  })

  it('is 0 on the deadline day and negative after it', () => {
    expect(daysLeft('2026-12-11', '2026-12-11')).toBe(0)
    expect(daysLeft('2026-12-10', '2026-12-11')).toBe(-1)
  })

  it('is null when either side is not a date', () => {
    expect(daysLeft(null, '2026-12-11')).toBeNull()
    expect(daysLeft('2026-12-11', 'today')).toBeNull()
  })
})

describe('isOpen', () => {
  it('stays open through the whole deadline date', () => {
    expect(isOpen('2026-12-11', '2026-12-11')).toBe(true)
  })

  it('is closed from the next day', () => {
    expect(isOpen('2026-12-11', '2026-12-12')).toBe(false)
  })

  it('treats an unreadable deadline as closed', () => {
    expect(isOpen(null, '2026-12-11')).toBe(false)
  })
})

describe('labels', () => {
  it('formats the date without a timezone round trip', () => {
    expect(formatDeadline('2026-12-31')).toBe('31 December 2026')
    expect(formatDeadline('2026-01-05')).toBe('5 January 2026')
  })

  it('says Closes today on the last day and Closed after it', () => {
    expect(remainingLabel('2026-12-11', '2026-12-11')).toBe('Closes today')
    expect(remainingLabel('2026-12-11', '2026-12-12')).toBe('Closed')
  })

  it('singularises one day', () => {
    expect(remainingLabel('2026-12-12', '2026-12-11')).toBe('1 day left')
  })

  it('joins the date and the count', () => {
    expect(deadlineLine('2026-12-31', '2026-12-11')).toBe('31 December 2026 · 20 days left')
  })
})

describe('opportunityPath', () => {
  it('encodes an id that needs it', () => {
    expect(opportunityPath('a b/c')).toBe('/opportunities/a%20b%2Fc')
  })
})
