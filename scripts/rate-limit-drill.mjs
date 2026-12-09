#!/usr/bin/env node
// Rate-limit burst drill: proves the distributed limiter is actually counting, on a deployed environment.
//
// It exists because the limiter's unit tests can only prove the module agrees with itself. The claim that matters —
// "a burst from one actor gets 429 with Retry-After" — crosses Vercel, Upstash and the endpoint that calls them, and
// none of those are in a unit test. Run it against staging, never production.
//
//   node scripts/rate-limit-drill.mjs --url https://<staging-host>/api/submit-public --count 45
//
// The payload is deliberately incomplete. `submit-public` counts the request *before* it validates, so a body that
// fails validation still consumes budget and answers 400 — which means the drill drives the counter without inserting
// 30 contact messages into the database.
import { setTimeout as sleep } from 'node:timers/promises'

const DEFAULT_LIMIT = 30 // the `contact` bucket
const DEFAULT_CONCURRENCY = 8

export function parseArgs(argv) {
  const args = { url: null, count: null, concurrency: DEFAULT_CONCURRENCY, limit: DEFAULT_LIMIT, windowSeconds: 60 }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    const value = argv[i + 1]
    if (!flag.startsWith('--')) continue
    const key = flag.slice(2)
    if (key === 'url') args.url = value
    else if (key === 'count') args.count = Number(value)
    else if (key === 'concurrency') args.concurrency = Number(value)
    else if (key === 'limit') args.limit = Number(value)
    else if (key === 'window') args.windowSeconds = Number(value)
    i += 1
  }
  if (!args.count) args.count = args.limit + 12
  return args
}

/**
 * Judge a completed drill.
 *
 * A pass needs all three: every request answered, at least one 429, and every 429 carrying a Retry-After header. The
 * third is the one people forget to check, and a 429 without a reset time is only half a limit — a client that cannot
 * be told when to come back retries immediately and re-triggers it.
 */
export function summariseDrill(results) {
  const statuses = results.map((r) => r.status)
  const ok = statuses.filter((s) => s >= 200 && s < 300).length
  const limited = statuses.filter((s) => s === 429).length
  // 400 (failed validation), 403 (failed Turnstile) and 422 all mean "the limiter let this one through and the
  // endpoint rejected it", which is the situation the drill is trying to produce.
  const rejected = statuses.filter((s) => s === 400 || s === 403 || s === 422).length
  const serverErrors = statuses.filter((s) => s >= 500)
  const other = statuses.filter((s) => !(s === 429 || (s >= 200 && s < 300) || s === 400 || s === 403 || s === 422 || s >= 500))
  const limitedWithoutRetryAfter = results.filter((r) => r.status === 429 && !r.retryAfter).length

  const problems = []
  if (!statuses.length) problems.push('no requests were made')
  if (!limited) problems.push('no 429 was returned, so the limiter did not engage at this rate')
  if (limitedWithoutRetryAfter) problems.push(`${limitedWithoutRetryAfter} 429(s) had no Retry-After header`)
  if (ok) problems.push(`${ok} request(s) were accepted outright — the drill inserted real rows or hit an unlimited route`)
  if (serverErrors.length) problems.push(`${serverErrors.length} request(s) failed with 5xx (503 usually means the route is paused, not limited)`)
  if (other.length) problems.push(`unexpected status(es): ${[...new Set(other)].join(', ')}`)

  return { statuses, ok, limited, rejected, serverErrors, other, limitedWithoutRetryAfter, problems, passed: problems.length === 0 }
}

async function burst({ url, count, concurrency }) {
  const results = []
  let next = 0

  async function worker() {
    while (next < count) {
      next += 1
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-drill': 'rate-limit-drill' },
          // Incomplete on purpose: passes the type check, fails validation after the counter.
          body: JSON.stringify({ type: 'contact' }),
        })
        results.push({ status: response.status, retryAfter: response.headers.get('retry-after') })
      } catch (error) {
        results.push({ status: 0, retryAfter: null, error: error.message })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, count) }, worker))
  return results
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.url) {
    console.error('Usage: node scripts/rate-limit-drill.mjs --url https://<staging-host>/api/submit-public [--count 45]')
    process.exit(2)
  }
  if (/nammeshub\.com\.ng/.test(args.url) && !args.url.includes('staging')) {
    // The limiter keys on the caller's address, so a drill against production would throttle a real campus network.
    console.error('Refusing to drill production. Point --url at a staging deployment.')
    process.exit(2)
  }

  console.log(`Drilling ${args.url} — ${args.count} requests, ${args.concurrency} at a time, limit ${args.limit}/min`)
  const results = await burst(args)
  const summary = summariseDrill(results)

  console.log(`\n  2xx ${summary.ok}   400 ${summary.rejected}   429 ${summary.limited}   other ${summary.other.length}`)
  if (summary.passed) {
    console.log(`\nPASS — the limiter engaged after the first ${summary.rejected} requests and every 429 carried Retry-After.`)
    process.exit(0)
  }
  console.error('\nFAIL')
  for (const problem of summary.problems) console.error(`  - ${problem}`)
  console.error(`\nWait ${args.windowSeconds}s for the window to reset before retrying.`)
  await sleep(0)
  process.exit(1)
}

// Only run when executed directly, so the pure helpers above stay importable by the test.
if (process.argv[1] && process.argv[1].endsWith('rate-limit-drill.mjs')) {
  main()
}
