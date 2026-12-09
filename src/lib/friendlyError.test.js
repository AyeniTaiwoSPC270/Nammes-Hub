import { describe, it, expect, vi, afterEach } from 'vitest'
import { friendlyError, GENERIC_ERROR_MESSAGE } from './friendlyError'

const withStatus = (status) => Object.assign(new Error('raw body'), { status })

describe('friendlyError', () => {
  it('maps 401 to a sign-in prompt', () => {
    expect(friendlyError(withStatus(401))).toMatch(/session has expired/i)
  })

  it('maps 403 to a permission sentence', () => {
    expect(friendlyError(withStatus(403))).toMatch(/permission/i)
  })

  it('maps 404 to a removed-item sentence', () => {
    expect(friendlyError(withStatus(404))).toMatch(/no longer exists/i)
  })

  it('maps 409 to a conflict sentence', () => {
    expect(friendlyError(withStatus(409))).toMatch(/conflicts/i)
  })

  it('maps 429 to a wait-and-retry sentence', () => {
    expect(friendlyError(withStatus(429))).toMatch(/too many attempts/i)
  })

  it('maps 500 to a server sentence', () => {
    expect(friendlyError(withStatus(500))).toMatch(/server ran into a problem/i)
  })

  it('maps a unique violation code to "already exists"', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate key value violates unique constraint "x"' })).toMatch(
      /already exists/i,
    )
  })

  it('maps a foreign-key violation code to "still in use"', () => {
    expect(friendlyError({ code: '23503', message: 'violates foreign key constraint' })).toMatch(/still uses this/i)
  })

  it('maps a missing-row PostgREST code', () => {
    expect(friendlyError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })).toMatch(
      /no longer exists/i,
    )
  })

  it('translates a network failure instead of showing "Failed to fetch"', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/offline|connection/i)
  })

  it('keeps a short human message from the server', () => {
    expect(friendlyError(new Error('Answer this question first'))).toBe('Answer this question first')
  })

  it('hides a technical message that is not in the map', () => {
    expect(friendlyError(new Error('relation "merch_orders" does not exist'))).toBe(GENERIC_ERROR_MESSAGE)
  })

  it('falls back for an unknown shape', () => {
    expect(friendlyError(undefined)).toBe(GENERIC_ERROR_MESSAGE)
  })
})

describe('reportMutationError', () => {
  afterEach(() => {
    vi.resetModules()
  })

  it('sends the mapped sentence to the registered reporter', async () => {
    const { registerErrorReporter, reportMutationError } = await import('./friendlyError')
    const fn = vi.fn()
    registerErrorReporter(fn)
    reportMutationError(withStatus(429))
    expect(fn).toHaveBeenCalledWith(expect.stringMatching(/too many attempts/i))
    registerErrorReporter(null)
  })

  it('does nothing when no reporter is registered', async () => {
    const { registerErrorReporter, reportMutationError } = await import('./friendlyError')
    registerErrorReporter(null)
    expect(() => reportMutationError(withStatus(400))).not.toThrow()
  })
})
