// Distributed rate limiting over Upstash Redis REST.
//
// `createRateLimiter` in quiz.js counts requests in one serverless instance's memory, so a burst spread across Vercel's
// instances is only partly slowed. This module counts in Redis instead, which every instance sees, at the cost of one
// HTTP round trip per limited request.
//
// Fixed window, not sliding: INCR the counter, set its expiry on the first hit of the window, read the TTL. That is
// three commands in one pipeline, and a fixed window is the trade the design notes take because a counter that can
// reset mid-burst is still enough to stop a script.
//
// Unconfigured or unreachable Redis fails OPEN by default: a limiter outage must not take the site down. Callers that
// guard money or votes (a form submission is neither, a ballot is) pass `failClosed`, and then an unreachable Redis
// refuses the request instead, because accepting a hundred votes during an outage is the worse failure. Missing keys
// (never configured) still fail open -- see the note in `limitRequest`.

import { clientIp } from './quiz.js'

const MESSAGE = 'Too many requests. Try again in a minute.'
const WARNED = new Set()

export function rateLimitKey(bucket, identity) {
  return `rl:${bucket}:${identity}`
}

// One identity for the limiter, in preference order: an explicit authenticated id, the caller's user id when the
// request carries one, otherwise the first `x-forwarded-for` hop. Vercel sets that header; nothing else may, because
// this endpoint is only reachable through it.
export function identityFor(req, userId = null) {
  if (typeof userId === 'string' && userId) return `user:${userId}`
  return `ip:${clientIp(req)}`
}

function config(env) {
  const url = env?.UPSTASH_REDIS_REST_URL
  const token = env?.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  return { url: String(url).replace(/\/+$/, ''), token }
}

// Returns { ok, remaining, reset } (`reset` in seconds). Throws only on a transport failure the caller must decide
// about, so the fail-open/fail-closed rule stays with the caller.
export async function rateLimit(key, limit, windowSeconds = 60, { env = process.env, fetchImpl = fetch } = {}) {
  const redis = config(env)
  if (!redis) {
    const warning = '[rate-limit] UPSTASH_REDIS_REST_URL/TOKEN are not set; limiter is not counting'
    if (!WARNED.has(warning)) {
      WARNED.add(warning)
      console.warn(warning)
    }
    return { ok: true, remaining: limit, reset: windowSeconds, configured: false }
  }

  const response = await fetchImpl(`${redis.url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${redis.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, String(windowSeconds), 'NX'],
      ['TTL', key],
    ]),
    signal: AbortSignal.timeout(1500),
  })
  if (!response.ok) throw new Error(`Upstash responded ${response.status}`)

  const results = await response.json()
  const count = Number(results?.[0]?.result ?? 0)
  const ttl = Number(results?.[2]?.result ?? windowSeconds)
  return {
    ok: count <= limit,
    remaining: Math.max(0, limit - count),
    // A key with no expiry (Redis can lose EXPIRE if the pipeline raced) reports -1; the window length is the safe answer.
    reset: ttl > 0 ? ttl : windowSeconds,
    configured: true,
  }
}

export function sendTooManyRequests(res, resetSeconds) {
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil(resetSeconds))))
  res.status(429).json({ error: MESSAGE })
}

// The wrapper handlers use. Returns true when the request may continue; it has already answered the caller when it
// returns false, so callers only need `if (!allowed) return`.
export async function limitRequest(
  req,
  res,
  {
    bucket,
    limit,
    windowSeconds = 60,
    userId = null,
    // A caller with a better identity than the address -- a ballot's device hash, say -- passes it here.
    identity = null,
    failClosed = false,
    env = process.env,
    fetchImpl = fetch,
  } = {},
) {
  const key = rateLimitKey(bucket, identity || identityFor(req, userId))
  let result
  try {
    result = await rateLimit(key, limit, windowSeconds, { env, fetchImpl })
  } catch (error) {
    console.warn('[rate-limit] redis unavailable', error?.message ?? error)
    if (!failClosed) return true
    sendTooManyRequests(res, windowSeconds)
    return false
  }
  // A missing key is a deployment mistake, not an outage, so it warns and lets the request through even for votes:
  // failing closed here would mean a fresh environment (local, a new preview, the test suite) can never cast a ballot
  // and the only clue is a warning in a log nobody reads yet. An unreachable Redis in a configured production IS the
  // outage this flag exists for (see the catch above).
  if (result.ok) {
    if (result.remaining !== undefined) res.setHeader('X-RateLimit-Remaining', String(result.remaining))
    return true
  }
  sendTooManyRequests(res, result.reset)
  return false
}
