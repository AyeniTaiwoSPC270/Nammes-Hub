// Request-body validation at the boundary. Kept out of api/_lib/validate.js on purpose: that module is
// imported by browser code and must stay dependency-free, while this one pulls in zod and belongs to the
// server only.
//
// The contract is deliberately small: a schema either parses the body or the request stops here with a 400
// carrying the first hand-written message. Handlers still own the meaning of the payload; this wrapper only
// stops malformed shapes (wrong type, oversized string, wrong container) before they reach handler code.
import { z } from 'zod'

export const withValidatedBody = (schema, handler) => async (req, res) => {
  const parsed = schema.safeParse(req.body ?? {})
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return res.status(400).json({ error: first?.message ?? 'Invalid request.' })
  }
  return handler(req, res, parsed.data)
}

// Query strings are validated where they are unbounded (paging), not exhaustively.
export const withQuery = (schema, handler) => async (req, res) => {
  const parsed = schema.safeParse(req.query ?? {})
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return res.status(400).json({ error: first?.message ?? 'Invalid request.' })
  }
  return handler(req, res, parsed.data)
}

// Paging is the one query shape worth enforcing: an unbounded pageSize is a free way to ask the database
// for the whole table.
export const PageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})
