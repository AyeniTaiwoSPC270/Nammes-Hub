import { describe, expect, it } from 'vitest'
import { createAdminSearchHandler } from './admin-search.js'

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
  // Every source read fails in this fake. The handler must still answer 200 with no results: one
  // broken type is not allowed to take the palette down.
  const failingQuery = {
    select: () => failingQuery,
    or: () => failingQuery,
    ilike: () => failingQuery,
    eq: () => failingQuery,
    is: () => failingQuery,
    order: () => failingQuery,
    limit: async () => ({ data: null, error: { message: 'table unavailable' } }),
  }

  return {
    auth: {
      getUser: async (token) =>
        token === 'good'
          ? { data: { user: { id: 'admin-1' } }, error: null }
          : { data: { user: null }, error: { message: 'invalid' } },
    },
    from: (table) => {
      if (table === 'admins') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: isAdmin ? { is_owner: false } : null, error: null }),
            }),
          }),
        }
      }
      if (table === 'feature_flags') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { enabled: false }, error: null }),
            }),
          }),
        }
      }
      return failingQuery
    },
  }
}

function request(query, { method = 'GET', token = 'good' } = {}) {
  return { method, headers: token ? { authorization: `Bearer ${token}` } : {}, query }
}

describe('admin search handler', () => {
  it('refuses a request with no session', async () => {
    const res = fakeRes()
    await createAdminSearchHandler({ getClient: () => fakeDb() })(request({ q: 'orders' }, { token: '' }), res)
    expect(res.statusCode).toBe(401)
  })

  it('refuses a signed-in non-admin', async () => {
    const res = fakeRes()
    await createAdminSearchHandler({ getClient: () => fakeDb({ isAdmin: false }) })(request({ q: 'orders' }), res)
    expect(res.statusCode).toBe(403)
  })

  it('refuses anything but GET', async () => {
    const res = fakeRes()
    await createAdminSearchHandler({ getClient: () => fakeDb() })(request({ q: 'orders' }, { method: 'POST' }), res)
    expect(res.statusCode).toBe(405)
  })

  it('returns an empty list for a one-character term without querying', async () => {
    const res = fakeRes()
    await createAdminSearchHandler({ getClient: () => fakeDb() })(request({ q: 'a' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.results).toEqual([])
  })

  it('answers 200 with what succeeded when every source fails', async () => {
    const res = fakeRes()
    await createAdminSearchHandler({ getClient: () => fakeDb() })(request({ q: 'orders' }), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.results).toEqual([])
    expect(res.headers['Cache-Control']).toBe('no-store')
  })
})
