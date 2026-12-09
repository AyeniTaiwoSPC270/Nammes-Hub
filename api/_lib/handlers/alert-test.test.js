import { describe, expect, it } from 'vitest'
import { createAlertTestHandler } from './alert-test.js'

function fakeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (body) => {
    res.body = body
    return res
  }
  res.setHeader = (key, value) => {
    res.headers[key] = value
  }
  return res
}

function fakeDb({ isAdmin = true } = {}) {
  function from(table) {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => (table === 'admins' ? { data: isAdmin ? { is_owner: false } : null, error: null } : { data: null, error: null }),
    }
    return query
  }
  return {
    auth: {
      getUser: async (token) =>
        token === 'good' ? { data: { user: { id: 'admin-1' } }, error: null } : { data: { user: null }, error: { message: 'invalid' } },
    },
    from,
  }
}

function request(token = 'good') {
  return { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: {} }
}

describe('alert-test handler', () => {
  it('sends the test message for an admin and answers 200', async () => {
    const sentText = []
    const res = fakeRes()
    await createAlertTestHandler({ getClient: () => fakeDb(), send: async (text) => (sentText.push(text), true) })(request(), res)

    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ sent: true })
    expect(sentText).toEqual(['NAMMES Hub alert pipeline OK (test)'])
  })

  it('fails with 502 when Telegram refuses, rather than claiming the channel works', async () => {
    const res = fakeRes()
    await createAlertTestHandler({ getClient: () => fakeDb(), send: async () => false })(request(), res)

    expect(res.statusCode).toBe(502)
    expect(res.body.sent).toBe(false)
    expect(res.body.error).toMatch(/TELEGRAM_BOT_TOKEN/)
  })

  it('refuses a signed-in non-admin without sending anything', async () => {
    let sent = false
    const res = fakeRes()
    await createAlertTestHandler({ getClient: () => fakeDb({ isAdmin: false }), send: async () => (sent = true) })(request(), res)

    expect(res.statusCode).toBe(403)
    expect(sent).toBe(false)
  })

  it('refuses an unauthenticated call', async () => {
    const res = fakeRes()
    await createAlertTestHandler({ getClient: () => fakeDb(), send: async () => true })(request('bad'), res)

    expect(res.statusCode).toBe(401)
  })

  it('only answers POST', async () => {
    const res = fakeRes()
    await createAlertTestHandler({ getClient: () => fakeDb(), send: async () => true })({ method: 'GET', headers: {} }, res)

    expect(res.statusCode).toBe(405)
  })
})
