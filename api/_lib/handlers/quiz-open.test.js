import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createQuizOpenHandler } from './quiz-open.js'
import { QUIZ, fakeDb, fakeRes } from '../quizTestKit.js'

const NOW = Date.parse('2026-11-09T15:00:00.000Z')

function session(over = {}) {
  return {
    id: 's1',
    quiz_id: QUIZ,
    join_code: '123456',
    state: 'lobby',
    current_question_index: -1,
    max_players: 40,
    open_join: true,
    autopilot: true,
    scheduled_at: null,
    lobby_start_at: null,
    game_options: {},
    ...over,
  }
}

// The cache is injected as a no-op so the suite never reaches for Redis, and a test that cares can pass its own.
async function list(db, cache = { get: async () => null, set: async () => true }) {
  const res = fakeRes()
  await createQuizOpenHandler(() => db, { now: () => NOW, cache })({ method: 'GET', headers: {} }, res)
  return res
}

describe('the open list', () => {
  it('is public, and says nothing about who is in the room', async () => {
    const db = fakeDb({
      quizzes: [{ id: QUIZ, title: 'PHY 201 — Mid-semester' }],
      quiz_sessions: [session({ state: 'question', current_question_index: 0 })],
      quiz_players: [
        { id: 'p1', session_id: 's1', nickname: 'Ada' },
        { id: 'p2', session_id: 's1', nickname: 'Bola' },
      ],
    })
    const res = await list(db)
    expect(res.statusCode).toBe(200)
    expect(res.body.sessions).toHaveLength(1)
    expect(res.body.sessions[0]).toMatchObject({ title: 'PHY 201 — Mid-semester', joinCode: '123456', players: 2, state: 'question' })
    expect(JSON.stringify(res.body)).not.toContain('Ada')
    expect(JSON.stringify(res.body)).not.toContain('Bola')
  })

  it('leaves out closed rooms and games nobody opened', async () => {
    const db = fakeDb({
      quizzes: [{ id: QUIZ, title: 'Quiz' }],
      quiz_sessions: [
        session({ id: 'finished', state: 'finished' }),
        session({ id: 'private', open_join: false }),
        // Beyond the listing horizon: scheduled, but not for a week yet.
        session({ id: 'far', scheduled_at: new Date(NOW + 8 * 24 * 3_600_000).toISOString() }),
      ],
    })
    const res = await list(db)
    expect(res.body.sessions).toEqual([])
  })

  it('carries a countdown the phone can run on its own clock', async () => {
    const db = fakeDb({
      quizzes: [{ id: QUIZ, title: 'Quiz' }],
      quiz_sessions: [session({ lobby_start_at: new Date(NOW).toISOString() })],
    })
    const res = await list(db)
    expect(res.body.serverNow).toBe(NOW)
    expect(res.body.sessions[0].startsInMs).toBe(60_000)
  })

  // `fakeDb` answers with whole rows whatever the projection says, so the suite cannot notice a column the handler
  // reads but never asks for. This did happen: `isListed` returns false on a missing `open_join`, so the list came back
  // empty for every game ever made while every test above passed.
  it('selects the flag it then filters rows on', () => {
    const source = readFileSync(new URL('./quiz-open.js', import.meta.url), 'utf8')
    const select = source.match(/from\('quiz_sessions'\)[\s\S]*?\.select\('([^']+)'\)/)
    expect(select).not.toBeNull()
    const columns = select[1].split(',').map((name) => name.trim())
    for (const column of ['open_join', 'scheduled_at', 'lobby_start_at', 'game_options', 'autopilot']) expect(columns).toContain(column)
  })

  it('reports a quiz that closed its doors at the first question', async () => {
    const db = fakeDb({
      quizzes: [{ id: QUIZ, title: 'Quiz' }],
      quiz_sessions: [session({ state: 'question', current_question_index: 0, game_options: { late_join: false } })],
    })
    const res = await list(db)
    expect(res.body.sessions[0].lateJoin).toBe(false)
  })

  it('writes the answer it computed so the next poll in the same window costs nothing', async () => {
    const written = []
    const cache = { get: async () => null, set: async (key, value, ttl) => written.push({ key, value, ttl }) }
    const db = fakeDb({ quizzes: [{ id: QUIZ, title: 'Quiz' }], quiz_sessions: [session({ lobby_start_at: new Date(NOW).toISOString() })] })

    await list(db, cache)

    expect(written).toHaveLength(1)
    expect(written[0].key).toBe('quiz-open')
    expect(written[0].ttl).toBe(3)
    expect(written[0].value.cachedAt).toBe(NOW)
    expect(written[0].value.sessions[0]).toMatchObject({ startsInMs: 60_000 })
  })

  it('re-bases a cached countdown instead of serving the clock of the moment it was written', async () => {
    const cache = {
      get: async () => ({
        cachedAt: NOW - 1_000,
        sessions: [{ id: 's1', title: 'Quiz', startsInMs: 60_000, players: 3 }],
      }),
      set: async () => true,
    }
    // A database that throws: serving from cache has to be the whole answer, not a slower path around it.
    const db = () => {
      throw new Error('the database should not be read on a cache hit')
    }

    const res = await list(db, cache)

    expect(res.statusCode).toBe(200)
    expect(res.body.serverNow).toBe(NOW)
    expect(res.body.sessions[0].startsInMs).toBe(59_000)
  })
})
