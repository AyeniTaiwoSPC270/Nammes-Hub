import { describe, expect, it, vi } from 'vitest'
import { identityFor, limitRequest, rateLimit, rateLimitKey } from './rate-limit.js'

const ENV = { UPSTASH_REDIS_REST_URL: 'https://redis.example.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'tok' }

// A stand-in for the Upstash pipeline: `counts` lets a test say how many hits the window has already seen.
function fakeRedis({ count = 1, ttl = 42, ok = true, status = 200 } = {}) {
  const calls = []
  const fetchImpl = vi.fn(async (url, init) => {
    calls.push({ url, init })
    if (!ok) throw new Error('fetch failed')
    return {
      ok: status === 200,
      status,
      json: async () => [{ result: count }, { result: 1 }, { result: ttl }],
    }
  })
  return { fetchImpl, calls }
}

function fakeRes() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = String(value)
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
}

const req = (ip = '1.2.3.4', headers = {}) => ({ headers: { 'x-forwarded-for': ip, ...headers } })

describe('rateLimit', () => {
  it('counts through the pipeline and reports the window', async () => {
    const { fetchImpl, calls } = fakeRedis({ count: 3, ttl: 42 })
    const result = await rateLimit('rl:form:ip:1.2.3.4', 10, 60, { env: ENV, fetchImpl })

    expect(result).toMatchObject({ ok: true, remaining: 7, reset: 42, configured: true })
    expect(calls[0].url).toBe('https://redis.example.upstash.io/pipeline')
    expect(calls[0].init.headers.Authorization).toBe('Bearer tok')
    expect(JSON.parse(calls[0].init.body)).toEqual([
      ['INCR', 'rl:form:ip:1.2.3.4'],
      ['EXPIRE', 'rl:form:ip:1.2.3.4', '60', 'NX'],
      ['TTL', 'rl:form:ip:1.2.3.4'],
    ])
  })

  it('allows the request that lands exactly on the limit and refuses the next one', async () => {
    const onLimit = fakeRedis({ count: 10 })
    expect((await rateLimit('k', 10, 60, { env: ENV, fetchImpl: onLimit.fetchImpl })).ok).toBe(true)

    const overLimit = fakeRedis({ count: 11 })
    expect((await rateLimit('k', 10, 60, { env: ENV, fetchImpl: overLimit.fetchImpl })).ok).toBe(false)
  })

  it('treats a key with no expiry as the full window rather than a zero-second reset', async () => {
    const { fetchImpl } = fakeRedis({ count: 1, ttl: -1 })
    expect((await rateLimit('k', 10, 60, { env: ENV, fetchImpl })).reset).toBe(60)
  })

  it('fails open when Upstash is not configured', async () => {
    const fetchImpl = vi.fn()
    const result = await rateLimit('k', 5, 60, { env: {}, fetchImpl })
    expect(result).toMatchObject({ ok: true, configured: false })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('throws a non-2xx response so the caller can decide, rather than silently allowing', async () => {
    const { fetchImpl } = fakeRedis({ status: 500 })
    await expect(rateLimit('k', 5, 60, { env: ENV, fetchImpl })).rejects.toThrow('Upstash responded 500')
  })
})

describe('identityFor', () => {
  it('prefers an explicit user id over the address', () => {
    expect(identityFor(req('9.9.9.9'), 'abc')).toBe('user:abc')
  })

  it('falls back to the first forwarded hop, and says so when there is none', () => {
    expect(identityFor(req('1.1.1.1, 10.0.0.1'))).toBe('ip:1.1.1.1')
    expect(identityFor({ headers: {} })).toBe('ip:unknown')
  })

  it('builds the key the way the design names it', () => {
    expect(rateLimitKey('quiz-join', 'ip:1.2.3.4')).toBe('rl:quiz-join:ip:1.2.3.4')
  })
})

describe('limitRequest', () => {
  const opts = (overrides = {}) => ({
    bucket: 'form',
    limit: 2,
    env: ENV,
    ...overrides,
  })

  it('lets a request under the limit through and advertises what is left', async () => {
    const { fetchImpl } = fakeRedis({ count: 1 })
    const res = fakeRes()
    expect(await limitRequest(req(), res, opts({ fetchImpl }))).toBe(true)
    expect(res.statusCode).toBe(200)
    expect(res.headers['x-ratelimit-remaining']).toBe('1')
  })

  it('answers 429 with Retry-After and the shared message', async () => {
    const { fetchImpl } = fakeRedis({ count: 3, ttl: 17 })
    const res = fakeRes()
    expect(await limitRequest(req(), res, opts({ fetchImpl }))).toBe(false)
    expect(res.statusCode).toBe(429)
    expect(res.headers['retry-after']).toBe('17')
    expect(res.body).toEqual({ error: 'Too many requests. Try again in a minute.' })
  })

  it('fails open on a Redis outage by default', async () => {
    const { fetchImpl } = fakeRedis({ ok: false })
    const res = fakeRes()
    expect(await limitRequest(req(), res, opts({ fetchImpl }))).toBe(true)
    expect(res.statusCode).toBe(200)
  })

  it('fails closed on a Redis outage when the caller asked for that', async () => {
    const { fetchImpl } = fakeRedis({ ok: false })
    const res = fakeRes()
    expect(await limitRequest(req(), res, opts({ fetchImpl, failClosed: true, bucket: 'vote' }))).toBe(false)
    expect(res.statusCode).toBe(429)
  })

  it('fails open when the keys were never configured, even for a vote', async () => {
    // Blocking on a missing key would make a fresh environment unable to cast a ballot at all; the outage case above
    // is the one that refuses.
    const res = fakeRes()
    expect(await limitRequest(req(), res, opts({ env: {}, failClosed: true, bucket: 'vote' }))).toBe(true)
    expect(res.statusCode).toBe(200)
  })
})
