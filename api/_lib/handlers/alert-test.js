import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { sendTelegram } from '../telegram.js'

// Owner-triggered self-test for the alert pipeline, the sibling of `system-test`: that one proves the database
// is reachable, this one proves the ops channel is. Without it the only way to find out that Telegram is
// misconfigured is to have a real incident at 2am.
export function createAlertTestHandler({ getClient = getSupabaseAdmin, send = sendTelegram } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const caller = await getCaller(getClient(), bearerToken(req))
    if (caller.error) {
      res.status(caller.error[0]).json({ error: caller.error[1] })
      return
    }
    if (!caller.isAdmin) {
      res.status(403).json({ error: 'Admins only' })
      return
    }

    const sent = await send('NAMMES Hub alert pipeline OK (test)')
    // 502, not 200: the test exists to fail loudly when the channel is not wired, and a green answer here
    // would be the one lie the whole plan is trying to prevent.
    res.status(sent ? 200 : 502).json(
      sent ? { sent } : { sent, error: 'Telegram did not accept the message. Check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.' },
    )
  }
}

export default createAlertTestHandler()
