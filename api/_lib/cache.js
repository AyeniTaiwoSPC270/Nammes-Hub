// Read-through cache over Upstash Redis REST, the sibling of rate-limit.js and the same zero-dependency shape.
//
// Only public, non-per-user values belong here. A key that varies by caller would need the caller in it, and the
// moment it does, a bug in the key becomes one student reading another's row — so the module has no request helpers at
// all and callers pass literal keys.
//
// Every operation fails open: a Redis outage must degrade to the direct query, never to an error page. A miss and an
// outage are the same answer (`null`), which is what makes that safe to get wrong.
const PREFIX = 'cache:'

// Seconds. A key not listed here uses the caller's explicit ttl; there is deliberately no global default, because a
// silent 60-second cache on a new key is how stale data gets introduced by omission.
export const TTL = {
  'quiz-open': 3,
}

function config(env) {
  const url = env?.UPSTASH_REDIS_REST_URL
  const token = env?.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null
  return { url: String(url).replace(/\/+$/, ''), token }
}

const WARNED = new Set()
function warnOnce(message) {
  if (WARNED.has(message)) return
  WARNED.add(message)
  console.warn(message)
}

async function command(parts, { env = process.env, fetchImpl = fetch } = {}) {
  const redis = config(env)
  if (!redis) {
    warnOnce('[cache] UPSTASH_REDIS_REST_URL/TOKEN are not set; cache is disabled')
    return null
  }
  const response = await fetchImpl(redis.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${redis.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(parts),
  })
  if (!response.ok) throw new Error(`upstash answered ${response.status}`)
  return response.json()
}

/** The cached value, or null on a miss, an unconfigured cache or any failure. */
export async function cacheGet(key, options = {}) {
  try {
    const body = await command(['GET', PREFIX + key], options)
    if (!body || body.result == null) return null
    return JSON.parse(body.result)
  } catch (error) {
    warnOnce(`[cache] read failed for ${key}: ${error.message}`)
    return null
  }
}

/** Best-effort write. A caller never awaits this for correctness, only for ordering in tests. */
export async function cacheSet(key, value, ttlSeconds, options = {}) {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) return false
  try {
    await command(['SET', PREFIX + key, JSON.stringify(value), 'EX', String(Math.ceil(ttlSeconds))], options)
    return true
  } catch (error) {
    warnOnce(`[cache] write failed for ${key}: ${error.message}`)
    return false
  }
}

/** Remove keys after a write. One call, so a bust of three keys cannot half-happen across three round trips. */
export async function cacheBust(keys, options = {}) {
  const list = (Array.isArray(keys) ? keys : [keys]).filter(Boolean)
  if (!list.length) return false
  const redis = config(options.env ?? process.env)
  if (!redis) return false
  try {
    await command(['DEL', ...list.map((key) => PREFIX + key)], options)
    return true
  } catch (error) {
    warnOnce(`[cache] bust failed: ${error.message}`)
    return false
  }
}
