#!/usr/bin/env node
// Simulates a room full of phones playing one live quiz: join, poll state, answer, keep polling.
//
// It is deliberately a phone, not a database script. Every request goes through the same public endpoints
// PlayQuiz uses (`/api/quiz?action=join|state|answer`), so the numbers include Vercel, the rate limiter, the
// Supabase pooler and every query those handlers make. A harness that wrote straight to Postgres would measure
// a system nobody uses.
//
//   node scripts/quiz-load-drill.mjs --url https://<host> --code 123456 --players 70 --confirm
//
// `--confirm` is required for any host that is not obviously staging: this creates real quiz_players rows and
// writes real answers into whichever game the code belongs to. Point it at a session you are willing to throw
// away, and do not run it while a real room is playing.
//
// Two knobs matter because they are the endpoint's own limits, not ours:
//   - join allows ~15/min per serverless instance in memory and 120/min per address in Redis, so joins are paced
//     and a 429 is retried on its Retry-After instead of being counted as a failure;
//   - state allows 60 polls/min per player token, so the poll interval never goes below a second.
import { setTimeout as sleep } from 'node:timers/promises'

const MAX_PLAYERS = 150
const MIN_POLL_MS = 1100
// A phone that taps as the question closes is refused with one of these. That is the game's clock doing its job,
// not a defect, so it is counted as a late answer rather than as a client error.
const LATE_ANSWER = /already answered|question just closed|no question open/i
const CHOICE_TYPES = new Set(['multiple', 'truefalse', 'poll'])

export function parseArgs(argv) {
  const args = {
    url: null,
    code: null,
    players: 70,
    durationSeconds: 600,
    pollMs: 3000,
    joinConcurrency: 6,
    confirm: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    if (!flag.startsWith('--')) continue
    const key = flag.slice(2)
    if (key === 'confirm') args.confirm = true
    else if (key === 'url') args.url = argv[i + 1]
    else if (key === 'code') args.code = argv[i + 1]
    else if (key === 'players') args.players = Number(argv[i + 1])
    else if (key === 'duration') args.durationSeconds = Number(argv[i + 1])
    else if (key === 'poll') args.pollMs = Number(argv[i + 1])
    else if (key === 'join-concurrency') args.joinConcurrency = Number(argv[i + 1])
    else continue
    if (key !== 'confirm') i += 1
  }
  return args
}

export function percentiles(values, points = [50, 95, 99]) {
  if (!values.length) return Object.fromEntries(points.map((p) => [p, null]))
  const sorted = [...values].sort((a, b) => a - b)
  const out = {}
  for (const p of points) {
    const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
    out[p] = sorted[Math.max(0, index)]
  }
  return out
}

// What a phone would tap on this question. Returns null when the type needs a human (a typed answer, a diagram
// tap), because a wrong payload would be graded as a 400 and pollute the error rate with our own bug.
export function planAnswer(question, random = Math.random) {
  if (!question || question.answered) return null
  const type = question.type ?? 'multiple'
  const count = (question.options ?? []).length
  if (CHOICE_TYPES.has(type) && count > 0) {
    return { chosenIndex: Math.floor(random() * count) }
  }
  if (type === 'order' && count > 0) {
    return { order: Array.from({ length: count }, (_, i) => i) }
  }
  return null
}

export function summarise(results) {
  const live = results.filter((r) => !r.late)
  const statuses = live.map((r) => r.status)
  // Late answers are still real request latencies; only their status is excused.
  const latencies = results.map((r) => r.ms).filter((ms) => Number.isFinite(ms))
  const ok = statuses.filter((s) => s >= 200 && s < 300).length
  const throttled = statuses.filter((s) => s === 429).length
  const clientError = statuses.filter((s) => s >= 400 && s < 500 && s !== 429).length
  const serverError = statuses.filter((s) => s >= 500).length
  const network = statuses.filter((s) => s === 0).length
  const late = results.filter((r) => r.late).length
  const p = percentiles(latencies)
  return { total: results.length, ok, throttled, clientError, serverError, network, late, p50: p[50], p95: p[95], p99: p[99] }
}

async function postJson(url, body, timeoutMs = 20_000) {
  const started = Date.now()
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    let payload = null
    try {
      payload = await response.json()
    } catch {
      payload = null
    }
    return { status: response.status, payload, retryAfter: response.headers.get('retry-after'), ms: Date.now() - started }
  } catch (error) {
    return { status: 0, payload: null, retryAfter: null, ms: Date.now() - started, error: error.message }
  }
}

function baseUrl(raw) {
  return String(raw).replace(/\/+$/, '')
}

function isStaging(host) {
  return /staging|localhost|127\.0\.0\.1|\.local/.test(host)
}

function describeError(payload) {
  return payload && typeof payload.error === 'string' ? payload.error : null
}

// Joins are paced on purpose. A burst of 70 from one address still shares one rate-limit budget, and the
// per-instance counter answers some of them 429 however healthy the database is.
async function joinAll({ api, code, players, joinConcurrency, runId, log }) {
  const results = { joined: [], requests: [], failures: [], errors: new Map(), throttled: 0 }
  let next = 0
  let avatarId = 0

  async function one(index) {
    const nickname = `load-${runId}-${String(index + 1).padStart(2, '0')}`
    let attempts = 0
    while (attempts < 6) {
      attempts += 1
      const response = await postJson(`${api}/quiz?action=join`, { code, nickname, avatarId })
      results.requests.push({ status: response.status, ms: response.ms })
      if (response.status === 429) {
        results.throttled += 1
        const waitMs = Math.min(60, Number(response.retryAfter) || 10) * 1000
        await sleep(waitMs)
        continue
      }
      if (response.status === 200 && response.payload?.token) {
        results.joined.push({ nickname, token: response.payload.token })
        return
      }
      // A cast-only quiz rejects avatar 0. The first player to find that out fixes the id for everyone.
      const error = describeError(response.payload)
      if (response.status === 400 && /character/i.test(error ?? '')) {
        avatarId = Math.min(61, avatarId + 1)
        continue
      }
      const key = `${response.status}: ${error ?? response.error ?? 'unknown'}`
      results.errors.set(key, (results.errors.get(key) ?? 0) + 1)
      results.failures.push(nickname)
      return
    }
    results.errors.set('join: gave up after retries', (results.errors.get('join: gave up after retries') ?? 0) + 1)
    results.failures.push(nickname)
  }

  async function worker() {
    while (next < players) {
      next += 1
      await one(next - 1)
      if (next % 10 === 0) log(`joined ${results.joined.length}/${next}`)
      // Spread arrivals the way a hall does, rather than one instant burst.
      await sleep(250)
    }
  }

  await Promise.all(Array.from({ length: Math.min(joinConcurrency, players) }, worker))
  return results
}

async function playOne({ api, player, deadline, pollMs, stats, log }) {
  let lastIndex = -1
  let lobbySince = Date.now()

  while (Date.now() < deadline) {
    const state = await postJson(`${api}/quiz?action=state`, { token: player.token })
    stats.state.push({ status: state.status, ms: state.ms })
    if (state.status === 429) {
      await sleep(Math.min(30, Number(state.retryAfter) || 5) * 1000)
      continue
    }
    if (state.status !== 200 || !state.payload) {
      const key = `state ${state.status}: ${describeError(state.payload) ?? state.error ?? 'unknown'}`
      stats.errors.set(key, (stats.errors.get(key) ?? 0) + 1)
      await sleep(2000)
      continue
    }

    const session = state.payload.session ?? {}
    if (['finished', 'lobby', 'waiting'].includes(session.state)) {
      if (session.state === 'lobby' && Date.now() - lobbySince > 120_000) {
        log('still in the lobby after 2 minutes — is the host screen started?')
        lobbySince = Date.now()
      }
      await sleep(pollMs)
      continue
    }

    const question = state.payload.question
    const index = Number.isInteger(session.index) ? session.index : lastIndex
    if (session.state === 'question' && question && index !== lastIndex) {
      const payload = planAnswer(question)
      // A human does not answer instantly. Somewhere in the first half of the question, like a room does.
      const thinkMs = 800 + Math.random() * Math.min(6000, (question.timeLimitSeconds ?? 20) * 500)
      await sleep(thinkMs)
      if (payload) {
        const answer = await postJson(`${api}/quiz?action=answer`, { token: player.token, ...payload })
        const answerError = describeError(answer.payload) ?? answer.error ?? ''
        stats.answer.push({
          status: answer.status,
          ms: answer.ms,
          late: answer.status === 409 && LATE_ANSWER.test(answerError),
        })
        if (answer.status === 429) {
          await sleep(Math.min(30, Number(answer.retryAfter) || 5) * 1000)
        } else if (answer.status >= 400 && !LATE_ANSWER.test(answerError)) {
          const key = `answer ${answer.status}: ${answerError || 'unknown'}`
          stats.errors.set(key, (stats.errors.get(key) ?? 0) + 1)
        }
      }
      lastIndex = index
    } else if (session.state === 'question' && question && question.answered) {
      lastIndex = index
    }

    // Follow the server's own clock when it says when the next step is, otherwise poll at the interval.
    const nextStep = Number(session.nextStepInMs)
    const waitMs = Number.isFinite(nextStep) && nextStep > 0 ? Math.min(pollMs, nextStep) : pollMs
    await sleep(Math.max(MIN_POLL_MS, waitMs) + Math.random() * 400)
  }
}

function report(label, summary) {
  const pct = (value) => (value === null ? '   n/a' : `${value} ms`)
  console.log(
    `${label.padEnd(7)} ${String(summary.total).padStart(6)} req   ` +
      `2xx ${String(summary.ok).padStart(5)}   ` +
      `429 ${String(summary.throttled).padStart(4)}   ` +
      `4xx ${String(summary.clientError).padStart(4)}   ` +
      `5xx ${String(summary.serverError).padStart(4)}   ` +
      `net ${String(summary.network).padStart(3)}   ` +
      (summary.late ? `late ${String(summary.late).padStart(3)}   ` : '') +
      `p50 ${pct(summary.p50).padStart(7)}   p95 ${pct(summary.p95).padStart(7)}   p99 ${pct(summary.p99).padStart(7)}`,
  )
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const log = (message) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${message}`)

  if (!args.url || !args.code) {
    console.error('Usage: node scripts/quiz-load-drill.mjs --url https://<host> --code 123456 [--players 70] [--duration 600] [--confirm]')
    process.exit(2)
  }
  if (!/^\d{6}$/.test(args.code)) {
    console.error('--code must be the 6-digit join code.')
    process.exit(2)
  }
  if (!Number.isInteger(args.players) || args.players < 2 || args.players > MAX_PLAYERS) {
    console.error(`--players must be a whole number from 2 to ${MAX_PLAYERS}.`)
    process.exit(2)
  }

  const host = new URL(args.url).host
  if (!isStaging(host) && !args.confirm) {
    console.error(`Refusing to load-test ${host} without --confirm.`)
    console.error('This creates real players and answers in that game. Use a session you can throw away,')
    console.error('and only run it when no real room is playing. Re-run with --confirm if that is what you want.')
    process.exit(2)
  }

  const api = `${baseUrl(args.url)}/api`
  const runId = Math.random().toString(36).slice(2, 6)
  const deadline = Date.now() + args.durationSeconds * 1000

  console.log(`Drilling ${api} — game ${args.code}, ${args.players} players, ${args.durationSeconds}s, poll ${args.pollMs}ms`)
  if (!isStaging(host)) console.log('Target is not staging: this is running against a real deployment.')

  const joined = await joinAll({
    api,
    code: args.code,
    players: args.players,
    joinConcurrency: args.joinConcurrency,
    runId,
    log: (message) => log(message),
  })

  report('join', summarise(joined.requests))
  console.log(`        joined ${joined.joined.length}/${args.players}, throttled ${joined.throttled}, failed ${joined.failures.length}`)
  if (joined.errors.size) for (const [error, count] of joined.errors) console.log(`        ${count}x ${error}`)

  if (!joined.joined.length) {
    console.error('No player joined; nothing to measure. Check the join code and that the lobby is open.')
    process.exit(1)
  }

  // One phone, alone, polled ten times before anyone else moves. That is this deployment's floor: Vercel's region,
  // the Supabase round trip and the handler's own queries, with no contention at all. Comparing the room against
  // this is the difference between "slow everywhere" and "slowing down because of the room".
  const baseline = []
  for (let i = 0; i < 10; i += 1) {
    const probe = await postJson(`${api}/quiz?action=state`, { token: joined.joined[0].token })
    if (probe.status === 200) baseline.push(probe.ms)
    await sleep(200)
  }
  const baselineSummary = summarise(baseline.map((ms) => ({ status: 200, ms })))
  if (baseline.length) report('alone', baselineSummary)

  console.log('Playing. Start the game from the host screen if it is a hosted quiz; an open quiz starts itself.')
  const stats = { state: [], answer: [], errors: new Map() }
  const ticker = setInterval(() => {
    const players = joined.joined.length
    const polls = stats.state.length
    log(`live — ${players} players, ${polls} polls, ${stats.answer.length} answers`)
  }, 10_000)

  await Promise.all(joined.joined.map((player) => playOne({ api, player, deadline, pollMs: args.pollMs, stats, log })))
  clearInterval(ticker)

  const stateSummary = summarise(stats.state)
  const answerSummary = summarise(stats.answer)
  console.log('')
  report('state', stateSummary)
  report('answer', answerSummary)
  if (answerSummary.late) {
    console.log(`        ${answerSummary.late} late answer(s): the simulated tap landed after the question closed.`)
  }

  const failures = stateSummary.serverError + stateSummary.network + answerSummary.serverError + answerSummary.network
  const problems = []
  if (failures) problems.push(`${failures} request(s) failed with 5xx or a network error`)
  if (stateSummary.clientError || answerSummary.clientError) {
    problems.push(`${stateSummary.clientError + answerSummary.clientError} request(s) were refused with 4xx — read the errors below`)
  }
  // The 1500ms bar assumes a low-latency deployment. If one phone alone already takes 1.3s, a room at 1.8s is not
  // degradation, so judge the room against the floor as well as the absolute number.
  const floor = baselineSummary.p95
  const ceiling = floor === null ? 1500 : Math.max(1500, Math.round(floor * 2))
  if (stateSummary.p95 !== null && stateSummary.p95 > ceiling) {
    problems.push(`state p95 ${stateSummary.p95}ms is above ${ceiling}ms${floor === null ? '' : ` (one phone alone: ${floor}ms)`}`)
  } else if (stateSummary.p95 !== null && stateSummary.p95 > 1500) {
    console.log(`\nnote: state p95 ${stateSummary.p95}ms is above 1500ms, but one phone alone takes ${floor}ms, so that is deployment latency rather than load.`)
  }
  if (joined.joined.length < args.players) problems.push(`only ${joined.joined.length}/${args.players} joined`)

  if (stats.errors.size) {
    console.log('')
    for (const [error, count] of stats.errors) console.log(`  ${count}x ${error}`)
  }

  console.log('')
  if (!problems.length) {
    console.log(`PASS — ${args.players} simulated phones played with no 5xx and no network errors.`)
    process.exit(0)
  }
  console.error('FAIL')
  for (const problem of problems) console.error(`  - ${problem}`)
  console.error('')
  console.error('429s are throttling, not a crash: they are the limiter doing its job from one address.')
  process.exit(1)
}

if (process.argv[1] && process.argv[1].endsWith('quiz-load-drill.mjs')) {
  main()
}
