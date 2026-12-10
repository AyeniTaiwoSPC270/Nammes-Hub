import { describe, expect, it } from 'vitest'
import { DEFAULT_MONTHLY_CAP, monthStart, quotaState, shouldPause } from './emailQuota.js'

describe('shouldPause', () => {
  it('sends below the cap and pauses at it', () => {
    expect(shouldPause(2799, 2800)).toBe(false)
    // The email that reaches the cap is the last safe one; the next must wait.
    expect(shouldPause(2800, 2800)).toBe(true)
    expect(shouldPause(3000, 2800)).toBe(true)
  })

  it('never pauses on a missing or silly cap, because a bad config must not stop the queue', () => {
    expect(shouldPause(10_000, 0)).toBe(false)
    expect(shouldPause(10_000, Number.NaN)).toBe(false)
    expect(shouldPause(10_000, undefined)).toBe(true) // the default cap still applies
  })

  it('has a default below the provider ceiling, so a pause leaves the batch in flight room to finish', () => {
    expect(DEFAULT_MONTHLY_CAP).toBeLessThan(3000)
  })
})

describe('monthStart', () => {
  it('is the first instant of the month in UTC, the timezone Resend counts in', () => {
    expect(monthStart(new Date('2026-12-09T23:30:00.000Z'))).toBe('2026-12-01T00:00:00.000Z')
  })

  it('rolls over at UTC midnight, not local midnight', () => {
    expect(monthStart(new Date('2027-01-01T00:00:01.000Z'))).toBe('2027-01-01T00:00:00.000Z')
  })
})

describe('quotaState', () => {
  it('honours the manual kill switch without touching the database', async () => {
    let counted = false
    const state = await quotaState({
      env: { EMAIL_QUOTA_PAUSED: 'true' },
      count: async () => ((counted = true), 0),
    })

    expect(state.paused).toBe(true)
    expect(counted).toBe(false)
  })

  it('does not count at all when no cap is configured', async () => {
    let counted = false
    const state = await quotaState({ env: {}, count: async () => ((counted = true), 0) })

    expect(state.paused).toBe(false)
    expect(counted).toBe(false)
  })

  it('pauses when the month-to-date count reaches the cap', async () => {
    const state = await quotaState({ env: { EMAIL_MONTHLY_CAP: '10' }, count: async () => 10 })

    expect(state).toMatchObject({ paused: true, sent: 10, cap: 10 })
  })
})
