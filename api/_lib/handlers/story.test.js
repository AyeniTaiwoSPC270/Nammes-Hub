import { describe, expect, it, vi } from 'vitest'
import { createStoryPreviewHandler } from './storyPreview.js'
import { createStoryNotifyHandler } from './story-notify.js'
import { createStorySocialHandler } from './story-social.js'

function fakeRes() {
  const res = { statusCode: null, body: null, headers: {} }
  res.status = (code) => ((res.statusCode = code), res)
  res.setHeader = (key, value) => void (res.headers[key] = value)
  res.send = (body) => ((res.body = body), res)
  res.json = (body) => ((res.body = body), res)
  return res
}

/** Just enough of the Supabase client: each table answers with one row; a function row is given the filter value. */
function fakeClient(rows, { signed = true, followers = [] } = {}) {
  return {
    from: (table) => {
      let value
      const query = {
        select: () => query,
        eq: (_column, filter) => ((value = filter), query),
        maybeSingle: async () => ({ data: (typeof rows[table] === 'function' ? rows[table](value) : rows[table]) ?? null }),
      }
      return query
    },
    rpc: async (name) => (name === 'verify_webhook_signature' ? { data: signed } : { data: followers, error: null }),
  }
}

const POST = { id: 'p1', slug: 'hello', title: 'Hello <b>', summary: 'Sum', body: '', cover_url: '', status: 'published', email_followers: true }
const bot = { 'user-agent': 'WhatsApp/2.0' }
const signed = { 'x-webhook-signature': 's', 'x-webhook-timestamp': '1' }

describe('story preview', () => {
  const preview = (rows, headers) => {
    const res = fakeRes()
    const handler = createStoryPreviewHandler({ getClient: () => fakeClient(rows), shell: () => 'SHELL' })
    return handler({ query: { type: 'blog', slug: 'hello' }, headers }, res).then(() => res)
  }

  it('gives a crawler escaped tags for a published story', async () => {
    const res = await preview({ feature_flags: { enabled: true }, blog_posts: POST }, bot)
    expect(res.body).toContain('Hello &lt;b&gt;')
    expect(res.body).toContain('/api/story-image?type=blog&amp;slug=hello')
  })

  it('serves the shell when the feature is off, and to a browser', async () => {
    expect((await preview({ feature_flags: { enabled: false }, blog_posts: POST }, bot)).body).toBe('SHELL')
    expect((await preview({ feature_flags: { enabled: true }, blog_posts: POST }, { 'user-agent': 'Mozilla/5.0' })).body).toBe('SHELL')
  })
})

describe('story notify', () => {
  const run = async (rows, options, headers = signed) => {
    const enqueue = vi.fn(async (_client, list) => ({ queued: list.length, error: null }))
    const res = fakeRes()
    const handler = createStoryNotifyHandler({ getClient: () => fakeClient(rows, options), enqueue })
    await handler({ method: 'POST', headers, body: { table: 'blog_posts', id: 'p1' } }, res)
    return { res, enqueue }
  }
  const live = { feature_flags: { enabled: true }, blog_posts: POST }
  const followers = [{ email: 'a@example.com', token: 'tok-a' }]

  it('queues one email a follower, each with their own unsubscribe link', async () => {
    const { res, enqueue } = await run(live, { followers })
    expect(res.body).toEqual({ queued: 1 })
    const [row] = enqueue.mock.calls[0][1]
    expect(row.dedupeKey).toBe('story:blog_posts:p1:a@example.com')
    expect(row.html).toContain('/spotlight/unsubscribe?token=tok-a')
    expect(row.html).not.toContain('Hello <b>')
  })

  it('refuses an unsigned call', async () => {
    const { res, enqueue } = await run(live, { followers, signed: false })
    expect(res.statusCode).toBe(401)
    expect(enqueue).not.toHaveBeenCalled()
  })

  it('sends nothing for a draft or a switched-off feature', async () => {
    for (const rows of [{ ...live, blog_posts: { ...POST, status: 'draft' } }, { ...live, feature_flags: { enabled: false } }]) {
      const { enqueue } = await run(rows, { followers })
      expect(enqueue).not.toHaveBeenCalled()
    }
  })

  it('sends nothing while the email switch is off, and sends when its row is missing', async () => {
    const flags = (email) => (key) => (key === 'email_blog_posts' ? email : { enabled: true })
    const off = await run({ ...live, feature_flags: flags({ enabled: false }) }, { followers })
    expect(off.res.body).toEqual({ queued: 0 })
    expect(off.enqueue).not.toHaveBeenCalled()

    const missing = await run({ ...live, feature_flags: flags(null) }, { followers })
    expect(missing.res.body).toEqual({ queued: 1 })
  })
})

describe('story social picture', () => {
  const run = async ({ admin = true, body = { type: 'blog', id: 'p1' }, row = { ...POST, status: 'draft' }, fetchImage = async () => null } = {}) => {
    const client = fakeClient({ admins: admin ? { is_owner: false } : null, blog_posts: row })
    client.auth = { getUser: async (token) => (token === 'good' ? { data: { user: { id: 'u1' } } } : { error: true }) }
    const res = fakeRes()
    const handler = createStorySocialHandler({ getClient: () => client, fetchImage, logo: () => null })
    await handler({ method: 'POST', headers: { authorization: 'Bearer good' }, body }, res)
    return res
  }

  it('draws a draft for an admin and never caches it', async () => {
    const res = await run()
    expect(res.statusCode).toBe(200)
    expect(res.headers).toMatchObject({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' })
  })

  it('refuses a member, an unknown type and a missing row', async () => {
    expect((await run({ admin: false })).statusCode).toBe(403)
    expect((await run({ body: { type: 'constructor', id: 'p1' } })).statusCode).toBe(400)
    expect((await run({ row: null })).statusCode).toBe(404)
  })

  it('says so when the photo does not load, rather than drawing a card without it', async () => {
    expect((await run({ row: { ...POST, cover_url: 'https://example.com/a.jpg' } })).statusCode).toBe(502)
  })
})
