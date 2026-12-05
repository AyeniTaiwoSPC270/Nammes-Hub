import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { cleanSearchTerm, mergeSearchResults, SEARCH_SOURCES } from '../adminSearch.js'

// The admin palette's record search. One endpoint rather than a request per type: the palette is
// opened with a keystroke and has to feel instant, and twenty parallel Supabase reads behind one
// response is cheaper than twenty round trips from the browser.
//
// Reads use the service role so a table whose RLS policy is narrower than "admin can read it" does
// not silently drop a row from search. The caller is checked here first, and every source returns
// only the handful of columns needed to label a result — same posture as merch-purge.
export function createAdminSearchHandler({ getClient = getSupabaseAdmin } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const supabaseAdmin = getClient()
    const caller = await getCaller(supabaseAdmin, bearerToken(req))
    if (caller.error) {
      const [status, message] = caller.error
      res.status(status).json({ error: message })
      return
    }
    if (!caller.isAdmin) {
      res.status(403).json({ error: 'Admins only' })
      return
    }

    const term = cleanSearchTerm(req.query?.q)
    // One character matches most of the database and is never a useful search. Returning an empty
    // list keeps the palette quiet until there is something to search for.
    if (term.length < 2) {
      res.status(200).json({ results: [], term })
      return
    }

    // A source that fails (a table renamed, a column dropped) must not take the whole palette down;
    // the other types are still answers to what was typed.
    const settled = await Promise.allSettled(SEARCH_SOURCES.map((source) => source.run(supabaseAdmin, term)))

    // The group/icon live on the source, not the row, so the client gets them without a second map.
    const results = mergeSearchResults(
      settled.map((entry, index) => {
        if (entry.status !== 'fulfilled') return []
        const source = SEARCH_SOURCES[index]
        return entry.value.map((result) => ({
          group: source.group,
          icon: source.icon,
          ...result,
        }))
      }),
    )

    res.status(200).json({ results, term })
  }
}

export default createAdminSearchHandler()
