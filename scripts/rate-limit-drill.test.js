import { describe, expect, it } from 'vitest'
import { parseArgs, summariseDrill } from './rate-limit-drill.mjs'

const counted = (n) => Array.from({ length: n }, () => ({ status: 400, retryAfter: null }))
const limited = (n, retryAfter = '42') => Array.from({ length: n }, () => ({ status: 429, retryAfter }))

describe('the rate-limit drill verdict', () => {
  it('passes when the burst is counted first and then refused with a reset time', () => {
    const summary = summariseDrill([...counted(30), ...limited(12)])

    expect(summary.passed).toBe(true)
    expect(summary.rejected).toBe(30)
    expect(summary.limited).toBe(12)
  })

  it('fails when no 429 appears, because a limiter that never engages is the bug being drilled for', () => {
    const summary = summariseDrill(counted(42))

    expect(summary.passed).toBe(false)
    expect(summary.problems.join(' ')).toMatch(/no 429/i)
  })

  it('fails a 429 that carries no Retry-After', () => {
    const summary = summariseDrill([...counted(30), ...limited(5, null)])

    expect(summary.passed).toBe(false)
    expect(summary.problems.join(' ')).toMatch(/Retry-After/i)
  })

  it('fails when a request is accepted, because the drill would have written real rows', () => {
    const summary = summariseDrill([...counted(2), { status: 200, retryAfter: null }, ...limited(3)])

    expect(summary.passed).toBe(false)
    expect(summary.problems.join(' ')).toMatch(/accepted outright/i)
  })

  it('fails a 5xx and says that a paused route is not a passed drill', () => {
    const summary = summariseDrill([...counted(2), { status: 503, retryAfter: null }, ...limited(3)])

    expect(summary.passed).toBe(false)
    expect(summary.problems.join(' ')).toMatch(/paused/i)
  })
})

describe('the drill arguments', () => {
  it('defaults the burst to the limit plus a margin, so a pass is not an accident of count', () => {
    expect(parseArgs(['--url', 'https://x.test/api']).count).toBe(42)
  })

  it('reads an explicit count and concurrency', () => {
    const args = parseArgs(['--url', 'https://x.test/api', '--count', '90', '--concurrency', '3'])

    expect(args).toMatchObject({ url: 'https://x.test/api', count: 90, concurrency: 3 })
  })
})
