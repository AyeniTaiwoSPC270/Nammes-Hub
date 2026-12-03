import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { logError } from '../logError.js'
import { MERCH_PURGE_CONFIRMATION } from '../merchRules.js'

const ROUTE = 'merch-purge'
const BUCKETS = ['merch-images', 'merch-receipts']
// Storage's remove takes a list; keeping the chunks modest means a bucket with hundreds of receipts
// does not turn one big request into a timeout.
const REMOVE_CHUNK = 100

// Folders come back with a null id, files with one. Recursing only into folders is what makes this a
// walk of the whole bucket rather than one level of it.
async function collectPaths(supabaseAdmin, bucket, prefix, out) {
  const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix, { limit: 1000 })
  if (error) throw error
  for (const entry of data ?? []) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.id === null) await collectPaths(supabaseAdmin, bucket, path, out)
    else out.push(path)
  }
}

/**
 * Force-delete all merch, for an admin who wants the store empty again.
 *
 * Two halves, because only one can be done in SQL: the Storage API removes the files (deleting a row
 * from storage.objects leaves the object itself behind), then `merch_purge_all()` deletes the rows and
 * switches the flag off in one transaction. The typed phrase is checked here as well as in the UI so a
 * scripted call cannot empty the store by accident.
 */
export function createMerchPurgeHandler({ getClient = getSupabaseAdmin } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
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

    if (req.body?.confirm !== MERCH_PURGE_CONFIRMATION) {
      // The exact phrase, not a boolean: a `true` flag is easy to send by accident and impossible to
      // re-read later as "somebody meant this".
      res.status(400).json({ error: `Type ${MERCH_PURGE_CONFIRMATION} to confirm.` })
      return
    }

    let files = 0
    let filesFailed = 0
    for (const bucket of BUCKETS) {
      const paths = []
      try {
        await collectPaths(supabaseAdmin, bucket, '', paths)
      } catch (error) {
        console.error(`${ROUTE}: could not list the ${bucket} bucket`, error)
        await logError(supabaseAdmin, ROUTE, error, 500)
        res.status(500).json({ error: `Could not list the ${bucket} files. Nothing was deleted.` })
        return
      }
      for (let i = 0; i < paths.length; i += REMOVE_CHUNK) {
        const chunk = paths.slice(i, i + REMOVE_CHUNK)
        const { data, error } = await supabaseAdmin.storage.from(bucket).remove(chunk)
        if (error) {
          filesFailed += chunk.length
          continue
        }
        files += data?.length ?? chunk.length
      }
    }

    // The rows go even if some files could not, because the admin's intent is an empty store and a
    // stuck blob must not leave every order in place. The failure count tells them what to finish by
    // hand (Admin → Storage), rather than a success message that hides it.
    //
    // p_actor, not auth.uid(): this client holds the service role, which has no user, so the function
    // cannot ask who is calling. getCaller already verified the token and the admin row.
    const { data, error } = await supabaseAdmin.rpc('merch_purge_all', { p_actor: caller.user.id })
    if (error) {
      console.error(`${ROUTE}: could not purge the merch tables`, error)
      await logError(supabaseAdmin, ROUTE, error, 500)
      res.status(500).json({
        error: `The files were handled, but the merch records could not be deleted. ${error.message}`,
      })
      return
    }

    const counts = Array.isArray(data) ? (data[0] ?? {}) : (data ?? {})
    if (filesFailed) {
      await logError(supabaseAdmin, ROUTE, new Error(`${filesFailed} merch file(s) could not be removed`), 500)
    }
    res.status(200).json({ ...counts, files, filesFailed })
  }
}

export default createMerchPurgeHandler()
