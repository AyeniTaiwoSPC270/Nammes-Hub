import { createClient } from '@supabase/supabase-js'
import { limitRequest } from '../rate-limit.js'
import { cleanSearchTerm } from '../adminSearch.js'
import { PUBLIC_SEARCH_SOURCES, shapeGroup } from '../publicSearch.js'

// Reads with the anon key, not the service role: search must show exactly what an anonymous visitor
// can already open. The service role here would mean a drafted or flag-hidden row could surface in a
// public palette, which is the one thing a search endpoint must not do.
function anonClient() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

const MIN_TERM = 2

export function createSearchHandler({ getClient = anonClient, limit = limitRequest } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    // A keystroke-driven endpoint: without a limit one held-down key is a burst of five-table reads.
    const allowed = await limit(req, res, { bucket: 'search', limit: 30, windowSeconds: 60 })
    if (!allowed) return

    const term = cleanSearchTerm(req.query?.q)
    if (term.length < MIN_TERM) {
      res.status(200).json({ term, groups: {}, count: 0 })
      return
    }

    const db = getClient()
    const settled = await Promise.allSettled(PUBLIC_SEARCH_SOURCES.map((source) => source.run(db, term)))

    const groups = {}
    let count = 0
    settled.forEach((entry, index) => {
      // One unreadable table must not empty the whole palette; the other groups still answer.
      if (entry.status !== 'fulfilled') return
      const source = PUBLIC_SEARCH_SOURCES[index]
      const shaped = shapeGroup(source, entry.value, term)
      if (shaped.length === 0) return
      groups[source.id] = shaped
      count += shaped.length
    })

    // A term nobody could match is the only data this endpoint has about what the catalogue is
    // missing. It is a public catalogue term, so it is logged as-is, not hashed: the Vercel log is
    // the record an admin reads when deciding what to add. See ADMIN.md.
    if (count === 0) console.warn('[search] no results', JSON.stringify(term))

    res.status(200).json({ term, groups, count })
  }
}

export default createSearchHandler()
