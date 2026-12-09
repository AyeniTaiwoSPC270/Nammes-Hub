import { afterEach, describe, expect, it, vi } from 'vitest'
import { TTL, cacheBust, cacheGet, cacheSet } from './cache.js'

const ENV = { UPSTASH_REDIS_REST_URL: 'https://redis.test/', UPSTASH_REDIS_REST_TOKEN: 'token' }

function recorder({ result = null, ok = true, status = 200, throws = null } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    if (throws) throw new Error(throws)
    return { ok, status, json: async () => ({ result }) }
  }
  return { calls, fetchImpl }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('cacheGet', () => {
  it('reads the prefixed key and parses the stored json', async () => {
    const { calls, fetchImpl } = recorder({ result: JSON.stringify({ sessions: [] }) })

    await expect(cacheGet('quiz-open', { env: ENV, fetchImpl })).resolves.toEqual({ sessions: [] })
    // The trailing slash on the configured URL is stripped, so the path is always the bare origin.
    expect(calls[0].url).toBe('https://redis.test')
    expect(calls[0].body).toEqual(['GET', 'cache:quiz-open'])
  })

  it('treats a miss as null, not an error', async () => {
    const { fetchImpl } = recorder({ result: null })

    await expect(cacheGet('quiz-open', { env: ENV, fetchImpl })).resolves.toBeNull()
  })

  it('falls through to null when Redis answers 500', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fetchImpl } = recorder({ ok: false, status: 500 })

    await expect(cacheGet('quiz-open', { env: ENV, fetchImpl })).resolves.toBeNull()
  })

  it('is disabled, not broken, when the environment has no Redis', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { calls, fetchImpl } = recorder()

    await expect(cacheGet('quiz-open', { env: {}, fetchImpl })).resolves.toBeNull()
    expect(calls).toEqual([])
  })

  it('survives a value that is not json rather than taking the page down with it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fetchImpl } = recorder({ result: 'not json' })

    await expect(cacheGet('quiz-open', { env: ENV, fetchImpl })).resolves.toBeNull()
  })
})

describe('cacheSet', () => {
  it('writes with an expiry, so a key cannot outlive its window by omission', async () => {
    const { calls, fetchImpl } = recorder()

    await expect(cacheSet('quiz-open', { a: 1 }, TTL['quiz-open'], { env: ENV, fetchImpl })).resolves.toBe(true)
    expect(calls[0].body).toEqual(['SET', 'cache:quiz-open', JSON.stringify({ a: 1 }), 'EX', '3'])
  })

  it('rounds a fractional ttl up, because a sub-second expiry is a write nobody can ever read', async () => {
    const { calls, fetchImpl } = recorder()

    await cacheSet('quiz-open', 1, 1.2, { env: ENV, fetchImpl })
    expect(calls[0].body[4]).toBe('2')
  })

  it('refuses a ttl that is not a positive number instead of writing a key that never expires', async () => {
    const { calls, fetchImpl } = recorder()

    await expect(cacheSet('quiz-open', 1, 0, { env: ENV, fetchImpl })).resolves.toBe(false)
    expect(calls).toEqual([])
  })
})

describe('cacheBust', () => {
  it('deletes every key in one command', async () => {
    const { calls, fetchImpl } = recorder()

    await expect(cacheBust(['quiz-open', 'outlines:list'], { env: ENV, fetchImpl })).resolves.toBe(true)
    expect(calls[0].body).toEqual(['DEL', 'cache:quiz-open', 'cache:outlines:list'])
  })

  it('no-ops when Redis is unreachable, because a failed bust must not fail the write', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fetchImpl } = recorder({ ok: false, status: 503 })

    await expect(cacheBust('quiz-open', { env: ENV, fetchImpl })).resolves.toBe(false)
  })
})
