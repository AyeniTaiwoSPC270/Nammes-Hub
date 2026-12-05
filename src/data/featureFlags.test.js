import { describe, it, expect } from 'vitest'
import { resolveFlag } from './featureFlags.js'

// The hook itself needs a React Query client to render, but the decision it makes is this pure function.
describe('kill-switch resolution', () => {
  it('is on when the row is missing, so a failed read cannot hide a feature', () => {
    expect(resolveFlag(null)).toBe(true)
    expect(resolveFlag(undefined)).toBe(true)
  })

  it('follows an explicit false', () => {
    expect(resolveFlag({ enabled: false })).toBe(false)
  })

  it('follows an explicit true', () => {
    expect(resolveFlag({ enabled: true })).toBe(true)
  })

  it('honours a caller default when the row is absent', () => {
    expect(resolveFlag(null, false)).toBe(false)
  })
})
