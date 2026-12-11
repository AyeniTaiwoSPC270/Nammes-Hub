import { describe, expect, it } from 'vitest'
import { createSearchHandler } from './search.js'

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

// Every table read answers with one row, except the ones the test marks broken. The chain mirrors
// what publicSearch.js actually calls.
function fakeDb({ broken = [] } = {}) {
  return {
    from(table) {
      const query = {
        select: () => query,
        or: () => query,
        ilike: () => query,
        order: () => query,
        limit: async () =>
          broken.includes(table)
            ? { data: null, error: { message: 'table unavailable' } }
            : {
                // Opportunities are only searchable while open, so the shared fixture needs a
                // deadline that will not expire out from under the test.
                data: [
                  {
                    id: 1,
                    title: `${table} hit`,
                    code: 'CSC301',
                    level: 3,
                    semester: 1,
                    deadline: '2999-01-01',
                  },
                ],
                error: null,
              },
      }
      return query
    },
  }
}

function handlerFor(options = {}) {
  return createSearchHandler({
    getClient: () => fakeDb(options),
    limit: async () => true,
    ...options,
  })
}

describe('public search handler', () => {
  it('refuses anything but GET', async () => {
    const res = fakeRes()
    await handlerFor()({ method: 'POST', query: { q: 'csc' } }, res)
    expect(res.statusCode).toBe(405)
  })

  it('answers an empty result for a one-character term without reading the database', async () => {
    let read = false
    const handler = createSearchHandler({
      getClient: () => {
        read = true
        return fakeDb()
      },
      limit: async () => true,
    })
    const res = fakeRes()
    await handler({ method: 'GET', query: { q: 'c' } }, res)
    expect(read).toBe(false)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ term: 'c', groups: {}, count: 0 })
  })

  it('stops at the rate limit and says nothing about the catalogue', async () => {
    const res = fakeRes()
    const handler = createSearchHandler({
      getClient: () => fakeDb(),
      limit: async (req, response) => {
        response.status(429).json({ error: 'Too many requests. Try again in a minute.' })
        return false
      },
    })
    await handler({ method: 'GET', query: { q: 'csc' } }, res)
    expect(res.statusCode).toBe(429)
  })

  it('groups results by type and counts them', async () => {
    const res = fakeRes()
    await handlerFor()({ method: 'GET', query: { q: 'csc' } }, res)
    expect(res.statusCode).toBe(200)
    expect(Object.keys(res.body.groups).sort()).toEqual([
      'events',
      'news',
      'opportunities',
      'outlines',
      'resources',
    ])
    expect(res.body.count).toBe(5)
  })

  it('keeps the other groups when one table is unreadable', async () => {
    const res = fakeRes()
    await handlerFor({ broken: ['news', 'events'] })({ method: 'GET', query: { q: 'csc' } }, res)
    expect(res.statusCode).toBe(200)
    expect(res.body.groups.news).toBeUndefined()
    expect(res.body.groups.events).toBeUndefined()
    expect(res.body.groups.outlines).toHaveLength(1)
  })

  it('is not cached, because the answer belongs to the term', async () => {
    const res = fakeRes()
    await handlerFor()({ method: 'GET', query: { q: 'csc' } }, res)
    expect(res.headers['Cache-Control']).toBe('no-store')
  })
})
