import { inlineCss } from '../inlineCss.js'
import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { enqueueEmails } from '../emailQueue.js'
import { loadEmailDesign } from '../emailTemplates.js'
import { renderEmail, systemDesign } from '../emailDesign.js'
import { logError } from '../logError.js'
import { MERCH_TEMPLATE_IDS, merchDedupeKey, merchEmailContent, merchEmailEvent } from '../merchEmails.js'

const ROUTE = 'merch-notify'

/**
 * Renders and queues the one email a status change deserves.
 *
 * The status is the source of truth, never a value the browser sends: a caller may ask "tell the
 * student about this order" but cannot say *what* happened. That is why an old paid order can be
 * offered again safely -- the dedupe key in email_outbox makes the second attempt a no-op.
 */
export function createMerchNotifyHandler({
  getClient = getSupabaseAdmin,
  enqueue = enqueueEmails,
  getUserEmail = async (client, userId) => {
    const { data, error } = await client.auth.admin.getUserById(userId)
    if (error) throw error
    return data?.user?.email ?? null
  },
  now = () => new Date(),
} = {}) {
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

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : ''
    if (!orderId) {
      res.status(400).json({ error: 'A merchant order id is required.' })
      return
    }

    const { data: order, error: orderError } = await supabaseAdmin
      .from('merch_orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle()
    if (orderError) {
      console.error(`${ROUTE}: could not read the order`, orderError)
      await logError(supabaseAdmin, ROUTE, orderError, 500)
      res.status(500).json({ error: 'Could not read the order' })
      return
    }
    if (!order) {
      res.status(404).json({ error: 'Order not found' })
      return
    }
    // The student may ask for their own order's email; an admin may ask on their behalf. Nobody
    // else can make the Hub send mail to a student.
    if (order.user_id !== caller.user.id && !caller.isAdmin) {
      res.status(403).json({ error: 'That is not your order' })
      return
    }

    const event = merchEmailEvent(order)
    if (!event) {
      res.status(200).json({ queued: 0, event: null, skipped: 'no-email' })
      return
    }

    // Read the kill switch. A missing or unreadable row must not stop a transactional order email;
    // only an explicit `enabled = false` does, which is what the dark-launch seed sets.
    const { data: flag } = await supabaseAdmin
      .from('feature_flags')
      .select('enabled')
      .eq('key', 'merch')
      .maybeSingle()
    if (flag?.enabled === false) {
      res.status(200).json({ queued: 0, event, skipped: 'flag-off' })
      return
    }

    const { data: item } = await supabaseAdmin
      .from('merch_items')
      .select('name, payment_instructions, pickup_note')
      .eq('id', order.item_id)
      .maybeSingle()

    let email = null
    try {
      email = await getUserEmail(supabaseAdmin, order.user_id)
    } catch (error) {
      console.error(`${ROUTE}: could not read the recipient`, error)
      await logError(supabaseAdmin, ROUTE, error, 500)
      res.status(500).json({ error: 'Could not read the recipient' })
      return
    }
    if (!email) {
      res.status(200).json({ queued: 0, event, skipped: 'no-address' })
      return
    }

    const templateId = MERCH_TEMPLATE_IDS[event]
    const savedDesign = await loadEmailDesign(supabaseAdmin, templateId)
    const design = savedDesign ?? systemDesign(templateId)
    const content = merchEmailContent({ event, order, item: item ?? null })
    if (!content) {
      res.status(200).json({ queued: 0, event, skipped: 'no-content' })
      return
    }
    const html = inlineCss(renderEmail({ design, content, now: now() }))

    // A rejection needs an occurrence in its key: the same order can be rejected twice, with a new
    // receipt in between, and the second email is not a duplicate of the first.
    const occurrence =
      event === 'receipt_rejected' && order.receipt_submitted_at
        ? String(Date.parse(order.receipt_submitted_at) || order.receipt_submitted_at)
        : ''

    const { queued, error: queueError } = await enqueue(supabaseAdmin, [
      {
        kind: 'merch',
        to: email,
        subject: content.subject,
        html,
        dedupeKey: merchDedupeKey(order.id, event, email, occurrence),
      },
    ])
    if (queueError) {
      console.error(`${ROUTE}: could not queue the email`, queueError)
      await logError(supabaseAdmin, ROUTE, queueError, 500)
      res.status(500).json({ error: 'Could not queue the email' })
      return
    }

    res.status(200).json({ queued, event })
  }
}

export default createMerchNotifyHandler()
