import { describe, it, expect, vi } from 'vitest'
import { z } from 'zod'
import { withValidatedBody, withQuery, PageQuerySchema } from './validated.js'

function fakeRes() {
  const res = {}
  res.status = vi.fn(() => res)
  res.json = vi.fn(() => res)
  return res
}

describe('withValidatedBody', () => {
  const schema = z.object({ name: z.string({ error: 'Tell us your name.' }).min(1, 'Tell us your name.') })

  it('calls the handler with the parsed body when the body is valid', async () => {
    const handler = vi.fn((req, res) => res.status(200).json({ ok: true }))
    const res = fakeRes()
    await withValidatedBody(schema, handler)({ body: { name: 'Ada' } }, res)
    expect(handler).toHaveBeenCalledOnce()
    expect(handler.mock.calls[0][2]).toEqual({ name: 'Ada' })
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('answers 400 with the first hand-written message when the body is invalid', async () => {
    const handler = vi.fn()
    const res = fakeRes()
    await withValidatedBody(schema, handler)({ body: {} }, res)
    expect(handler).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ error: 'Tell us your name.' })
  })

  it('treats a missing body as an empty object', async () => {
    const res = fakeRes()
    await withValidatedBody(z.object({}).loose(), (req, response) => response.status(200).json({ ok: true }))({}, res)
    expect(res.status).toHaveBeenCalledWith(200)
  })
})

describe('withQuery', () => {
  it('coerces and bounds paging', () => {
    expect(PageQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 })
    expect(PageQuerySchema.parse({ page: '2', pageSize: '50' })).toEqual({ page: 2, pageSize: 50 })
    expect(PageQuerySchema.safeParse({ pageSize: '1000' }).success).toBe(false)
  })

  it('rejects a bad query before the handler runs', async () => {
    const handler = vi.fn()
    const res = fakeRes()
    await withQuery(PageQuerySchema, handler)({ query: { page: '0' } }, res)
    expect(handler).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
  })
})
