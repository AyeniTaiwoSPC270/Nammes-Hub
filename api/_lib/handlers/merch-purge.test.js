import { describe, expect, it } from 'vitest'
import { createMerchPurgeHandler } from './merch-purge.js'
import { MERCH_PURGE_CONFIRMATION } from '../merchRules.js'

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

// Files are named in the shape the buckets actually store them: one folder, one file. The fake walk
// has to see a folder as `id: null`, because that is the only signal the handler recurses on.
const BUCKET_FILES = {
  'merch-images': { '': ['drop-1'], 'drop-1': ['tee.webp', 'cap.webp'] },
  'merch-receipts': { '': ['user-1', 'user-2'], 'user-1': ['receipt.pdf'], 'user-2': ['receipt.jpg'] },
}

function fakeDb({ isAdmin = true, rpcError = null, removeError = null } = {}) {
  const removed = []
  const rpcCalls = []

  function from(table) {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => {
        if (table === 'admins') return { data: isAdmin ? { is_owner: false } : null, error: null }
        if (table === 'feature_flags') return { data: { enabled: false }, error: null }
        return { data: null, error: null }
      },
      upsert: async () => ({ error: null }),
    }
    return query
  }

  return {
    removed,
    rpcCalls,
    auth: {
      getUser: async (token) =>
        token === 'good'
          ? { data: { user: { id: 'admin-1' } }, error: null }
          : { data: { user: null }, error: { message: 'invalid' } },
    },
    from,
    storage: {
      from: (bucket) => ({
        list: async (prefix) => ({
          data: (BUCKET_FILES[bucket]?.[prefix] ?? []).map((name) =>
            (BUCKET_FILES[bucket]?.[name] ? { name, id: null } : { name, id: `${bucket}/${prefix}/${name}` }),
          ),
          error: null,
        }),
        remove: async (paths) => {
          if (removeError) return { data: null, error: removeError }
          removed.push({ bucket, paths })
          return { data: paths.map((name) => ({ name })), error: null }
        },
      }),
    },
    rpc: async (name, args) => {
      rpcCalls.push({ name, args })
      if (rpcError) return { data: null, error: rpcError }
      return { data: { items: 4, variants: 9, orders: 6, emails: 2, auditRows: 3 }, error: null }
    },
  }
}

function request(body, token = 'good') {
  return { method: 'POST', headers: { authorization: `Bearer ${token}` }, body }
}

describe('merch purge handler', () => {
  it('refuses a signed-in non-admin and deletes nothing', async () => {
    const db = fakeDb({ isAdmin: false })
    const res = fakeRes()
    await createMerchPurgeHandler({ getClient: () => db })(request({ confirm: MERCH_PURGE_CONFIRMATION }), res)

    expect(res.statusCode).toBe(403)
    expect(db.removed).toEqual([])
    expect(db.rpcCalls).toEqual([])
  })

  it('refuses a request without the typed phrase, even from an admin', async () => {
    const db = fakeDb()
    const res = fakeRes()
    await createMerchPurgeHandler({ getClient: () => db })(request({ confirm: 'yes' }), res)

    expect(res.statusCode).toBe(400)
    expect(db.removed).toEqual([])
    expect(db.rpcCalls).toEqual([])
  })

  it('empties both buckets, then deletes every row through the SQL function', async () => {
    const db = fakeDb()
    const res = fakeRes()
    await createMerchPurgeHandler({ getClient: () => db })(request({ confirm: MERCH_PURGE_CONFIRMATION }), res)

    expect(res.statusCode).toBe(200)
    // The folder entries themselves are walked, not removed.
    expect(db.removed).toEqual([
      { bucket: 'merch-images', paths: ['drop-1/tee.webp', 'drop-1/cap.webp'] },
      { bucket: 'merch-receipts', paths: ['user-1/receipt.pdf', 'user-2/receipt.jpg'] },
    ])
    // The service role has no auth.uid(), so the function is told who the verified admin is.
    expect(db.rpcCalls).toEqual([{ name: 'merch_purge_all', args: { p_actor: 'admin-1' } }])
    expect(res.body).toMatchObject({ items: 4, orders: 6, files: 4, filesFailed: 0 })
  })

  it('reports a file the Storage API would not remove instead of claiming success', async () => {
    const db = fakeDb({ removeError: { message: 'blocked' } })
    const res = fakeRes()
    await createMerchPurgeHandler({ getClient: () => db })(request({ confirm: MERCH_PURGE_CONFIRMATION }), res)

    expect(res.statusCode).toBe(200)
    expect(res.body.files).toBe(0)
    expect(res.body.filesFailed).toBe(4)
    // The rows still go: a stuck blob must not leave the store full of orders.
    expect(db.rpcCalls).toEqual([{ name: 'merch_purge_all', args: { p_actor: 'admin-1' } }])
  })

  it('answers 500 when the database purge fails', async () => {
    const db = fakeDb({ rpcError: { message: 'boom' } })
    const res = fakeRes()
    await createMerchPurgeHandler({ getClient: () => db })(request({ confirm: MERCH_PURGE_CONFIRMATION }), res)

    expect(res.statusCode).toBe(500)
    expect(res.body.error).toMatch(/records could not be deleted/i)
  })
})
