import { describe, expect, it } from 'vitest'
import { createSubmitPublicHandler } from '../submit-public.js'

const MATCH = '11111111-1111-4111-8111-111111111111'
const NOMINEE = '33333333-3333-4333-8333-333333333333'
const EDITION = '44444444-4444-4444-8444-444444444444'
const SPORT = '55555555-5555-4555-8555-555555555555'
const DEVICE = 'device-token-abc123'
const BALLOT = { match_id: MATCH, closes_at: '2099-01-01T00:00:00Z', revealed_at: null }

function fakeRes() {
  return {
    statusCode: 200,
    body: null,
    setHeader() {},
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
}

const req = (body) => ({ method: 'POST', headers: {}, body })

/**
 * A fake Supabase client that answers the exact chains this handler uses. Rows are looked up by
 * table, so a test states the database's answer instead of reproducing the query.
 */
function setup({
  flag = true,
  match = { id: MATCH, status: 'final' },
  ballot = BALLOT,
  nominee = { id: NOMINEE },
  matches = [{ id: MATCH, sport_id: SPORT, status: 'scheduled', starts_at: '2099-01-01T00:00:00Z' }],
  sports = [{ id: SPORT }],
  entrant = null,
  players = [],
  insertedEntrant = { id: 'entrant-1' },
  voteError = null,
  entrantError = null,
  upsertError = null,
} = {}) {
  const inserts = []
  const upserts = []
  let conflicted = false
  const client = {
    from(table) {
      const filters = {}
      let error = null
      const builder = {
        select: () => builder,
        eq: (col, value) => { filters[col] = value; return builder },
        in: (col, value) => { filters[col] = value; return builder },
        insert(row) {
          inserts.push({ table, row })
          error = table === 'hod_potm_votes' ? voteError : table === 'hod_prediction_entrants' ? entrantError : null
          if (error?.code === '23505') conflicted = true
          return builder
        },
        upsert(rows, options) {
          upserts.push({ table, rows, options })
          error = upsertError
          return builder
        },
        maybeSingle: async () => ({
          data: table === 'feature_flags'
            ? (flag === null ? null : { enabled: flag })
            : table === 'hod_matches'
              ? match
              : table === 'hod_potm_ballots'
                ? ballot
                : table === 'hod_potm_nominees'
                  ? nominee
                  : table === 'hod_prediction_entrants'
                    ? (entrant ?? (conflicted ? insertedEntrant : null))
                    : null,
          error: null,
        }),
        single: async () => ({ data: insertedEntrant, error }),
        then: (resolve, reject) => Promise.resolve({
          data:
            table === 'hod_matches'
              ? matches
              : table === 'hod_sports'
                ? sports
                : table === 'hod_players'
                  ? players
                  : [],
          error,
        }).then(resolve, reject),
      }
      return builder
    },
  }
  return { handler: createSubmitPublicHandler({ getClient: () => client, env: {} }), inserts, upserts }
}

const vote = (extra = {}) => ({ type: 'hod_vote', matchId: MATCH, nomineeId: NOMINEE, device: DEVICE, ...extra })
const prediction = (extra = {}) => ({
  type: 'hod_prediction',
  editionId: EDITION,
  device: DEVICE,
  nickname: 'Ada',
  level: 300,
  predictions: [{ matchId: MATCH, homeScore: 2, awayScore: 1 }],
  ...extra,
})

describe('submit-public: HOD Player of the Match vote', () => {
  it('stores a nominee vote with a hashed device and no raw token', async () => {
    const { handler, inserts } = setup()
    const res = fakeRes()
    await handler(req(vote()), res)

    expect(res.statusCode).toBe(200)
    const stored = inserts.find((call) => call.table === 'hod_potm_votes')
    expect(stored.row).toMatchObject({ match_id: MATCH, nominee_id: NOMINEE, write_in_name: null })
    expect(stored.row.device_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(JSON.stringify(stored.row)).not.toContain(DEVICE)
  })

  it('accepts a write-in', async () => {
    const { handler, inserts } = setup()
    const res = fakeRes()
    await handler(req(vote({ nomineeId: null, writeIn: '  Eniola  ' })), res)
    expect(res.statusCode).toBe(200)
    expect(inserts.find((call) => call.table === 'hod_potm_votes').row.write_in_name).toBe('Eniola')
  })

  it('maps a unique violation to a duplicate vote, not a server error', async () => {
    const { handler } = setup({ voteError: { code: '23505' } })
    const res = fakeRes()
    await handler(req(vote()), res)
    expect(res.statusCode).toBe(409)
  })

  it('refuses before the match is final, and when the ballot is missing, revealed or closed', async () => {
    for (const [config, code] of [
      [{ match: { id: MATCH, status: 'live' } }, 409],
      [{ ballot: null }, 409],
      [{ ballot: { ...BALLOT, revealed_at: '2026-01-01T00:00:00Z' } }, 409],
      [{ ballot: { ...BALLOT, closes_at: '2000-01-01T00:00:00Z' } }, 409],
    ]) {
      const { handler, inserts } = setup(config)
      const res = fakeRes()
      await handler(req(vote()), res)
      expect(res.statusCode, JSON.stringify(config)).toBe(code)
      expect(inserts).toHaveLength(0)
    }
  })

  it('refuses a nominee that is not on this ballot', async () => {
    const { handler, inserts } = setup({ nominee: null })
    const res = fakeRes()
    await handler(req(vote()), res)
    expect(res.statusCode).toBe(400)
    expect(inserts).toHaveLength(0)
  })

  it('refuses a missing device rather than storing one ballot for everybody', async () => {
    const { handler, inserts } = setup()
    const res = fakeRes()
    await handler(req(vote({ device: '' })), res)
    expect(res.statusCode).toBe(400)
    expect(inserts).toHaveLength(0)
  })

  it('honours the hod_fan kill switch', async () => {
    const { handler, inserts } = setup({ flag: false })
    const res = fakeRes()
    await handler(req(vote()), res)
    expect(res.statusCode).toBe(503)
    expect(inserts).toHaveLength(0)
  })
})

describe('submit-public: HOD predictions', () => {
  it('creates the entrant and upserts the card', async () => {
    const { handler, inserts, upserts } = setup()
    const res = fakeRes()
    await handler(req(prediction()), res)

    expect(res.statusCode).toBe(200)
    expect(inserts.find((call) => call.table === 'hod_prediction_entrants').row).toMatchObject({
      edition_id: EDITION,
      nickname: 'Ada',
      level: 300,
    })
    const saved = upserts.find((call) => call.table === 'hod_predictions')
    expect(saved.rows).toEqual([
      {
        entrant_id: 'entrant-1',
        match_id: MATCH,
        home_score: 2,
        away_score: 1,
        pick: null,
        // Sent as null, not omitted: a fan clearing a scorer pick has to clear the stored one too, and an
        // upsert that leaves the key out would keep the old answer.
        first_scorer_id: null,
        red_card_pick: null,
      },
    ])
    expect(saved.options).toEqual({ onConflict: 'entrant_id,match_id' })
  })

  it('stores a pick, not a scoreline, for a sport that asks for one', async () => {
    const { handler, upserts } = setup({ sports: [{ id: SPORT, prediction_kind: 'outcome' }] })
    const res = fakeRes()
    await handler(req(prediction({ predictions: [{ matchId: MATCH, pick: 'draw' }] })), res)

    expect(res.statusCode).toBe(200)
    expect(upserts.find((call) => call.table === 'hod_predictions').rows).toEqual([
      {
        entrant_id: 'entrant-1',
        match_id: MATCH,
        home_score: null,
        away_score: null,
        pick: 'draw',
        first_scorer_id: null,
        red_card_pick: null,
      },
    ])
  })

  it('stores a first scorer only from this fixture’s squads', async () => {
    const HOME = '66666666-6666-4666-8666-666666666666'
    const AWAY = '77777777-7777-4777-8777-777777777777'
    const PLAYER = '88888888-8888-4888-8888-888888888888'
    const STRANGER = '99999999-9999-4999-8999-999999999999'
    const extrasMatch = {
      id: MATCH,
      sport_id: SPORT,
      status: 'scheduled',
      starts_at: '2099-01-01T00:00:00Z',
      home_team_id: HOME,
      away_team_id: AWAY,
      prediction_extras: true,
    }
    const card = { matchId: MATCH, homeScore: 2, awayScore: 1, firstScorerId: PLAYER, redCardPick: 'yes' }

    const ok = setup({ matches: [extrasMatch], players: [{ id: PLAYER, team_id: HOME }] })
    const res = fakeRes()
    await ok.handler(req(prediction({ predictions: [card] })), res)
    expect(res.statusCode).toBe(200)
    expect(ok.upserts.find((call) => call.table === 'hod_predictions').rows[0]).toMatchObject({
      first_scorer_id: PLAYER,
      red_card_pick: true,
    })

    const foreign = setup({ matches: [extrasMatch], players: [{ id: PLAYER, team_id: HOME }] })
    const refused = fakeRes()
    await foreign.handler(req(prediction({ predictions: [{ ...card, firstScorerId: STRANGER }] })), refused)
    expect(refused.statusCode).toBe(400)
    expect(foreign.upserts).toEqual([])
  })

  it('refuses a draw for a sport that has no draw, and a scoreline for one that has no score', async () => {
    for (const [kind, sent] of [
      ['winner', { matchId: MATCH, pick: 'draw' }],
      ['outcome', { matchId: MATCH, homeScore: 2, awayScore: 1 }],
    ]) {
      const { handler, upserts } = setup({ sports: [{ id: SPORT, prediction_kind: kind }] })
      const res = fakeRes()
      await handler(req(prediction({ predictions: [sent] })), res)
      expect(res.statusCode, `${kind} accepted ${JSON.stringify(sent)}`).toBe(400)
      expect(upserts).toHaveLength(0)
    }
  })

  it('reuses an existing entrant and never rewrites the nickname', async () => {
    const { handler, inserts, upserts } = setup({ entrant: { id: 'entrant-9' } })
    const res = fakeRes()
    await handler(req(prediction({ nickname: 'Someone else' })), res)

    expect(res.statusCode).toBe(200)
    expect(inserts.filter((call) => call.table === 'hod_prediction_entrants')).toHaveLength(0)
    expect(upserts[0].rows[0].entrant_id).toBe('entrant-9')
  })

  it('adopts the row a concurrent tap created', async () => {
    const { handler, inserts, upserts } = setup({ entrantError: { code: '23505' } })
    const res = fakeRes()
    await handler(req(prediction()), res)
    expect(res.statusCode).toBe(200)
    expect(inserts.filter((call) => call.table === 'hod_prediction_entrants')).toHaveLength(1)
    expect(upserts[0].rows[0].entrant_id).toBe('entrant-1')
  })

  it('refuses a started or non-scheduled fixture', async () => {
    for (const match of [
      { id: MATCH, sport_id: SPORT, status: 'live', starts_at: '2099-01-01T00:00:00Z' },
      { id: MATCH, sport_id: SPORT, status: 'scheduled', starts_at: '2000-01-01T00:00:00Z' },
    ]) {
      const { handler, upserts } = setup({ matches: [match] })
      const res = fakeRes()
      await handler(req(prediction()), res)
      expect(res.statusCode).toBe(409)
      expect(upserts).toHaveLength(0)
    }
  })

  it('refuses a fixture from another edition', async () => {
    const { handler, upserts } = setup({
      matches: [{ id: MATCH, sport_id: '66666666-6666-4666-8666-666666666666', status: 'scheduled', starts_at: null }],
    })
    const res = fakeRes()
    await handler(req(prediction()), res)
    expect(res.statusCode).toBe(400)
    expect(upserts).toHaveLength(0)
  })

  it('is all-or-nothing: one locked fixture refuses the whole card', async () => {
    const OTHER = '22222222-2222-4222-8222-222222222222'
    const { handler, upserts } = setup({
      matches: [
        { id: MATCH, sport_id: SPORT, status: 'scheduled', starts_at: '2099-01-01T00:00:00Z' },
        { id: OTHER, sport_id: SPORT, status: 'final', starts_at: null },
      ],
    })
    const res = fakeRes()
    await handler(req(prediction({
      predictions: [
        { matchId: MATCH, homeScore: 1, awayScore: 0 },
        { matchId: OTHER, homeScore: 1, awayScore: 0 },
      ],
    })), res)
    expect(res.statusCode).toBe(409)
    expect(upserts).toHaveLength(0)
  })

  it('refuses a missing fixture and a missing device', async () => {
    const missing = setup({ matches: [] })
    const res = fakeRes()
    await missing.handler(req(prediction()), res)
    expect(res.statusCode).toBe(400)

    const noDevice = setup()
    const res2 = fakeRes()
    await noDevice.handler(req(prediction({ device: '' })), res2)
    expect(res2.statusCode).toBe(400)
    expect(noDevice.upserts).toHaveLength(0)
  })

  it('honours the hod_fan kill switch', async () => {
    const { handler, upserts } = setup({ flag: false })
    const res = fakeRes()
    await handler(req(prediction()), res)
    expect(res.statusCode).toBe(503)
    expect(upserts).toHaveLength(0)
  })
})
