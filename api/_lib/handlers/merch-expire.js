import { inlineCss } from '../inlineCss.js'
import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { isWebhookAuthentic } from '../webhookAuth.js'
import { enqueueEmails } from '../emailQueue.js'
import { loadEmailDesign } from '../emailTemplates.js'
import { renderEmail, systemDesign } from '../emailDesign.js'
import { logError } from '../logError.js'
import { MERCH_TEMPLATE_IDS, merchDedupeKey, merchEmailContent } from '../merchEmails.js'

const ROUTE = 'merch-expire'
const LOOKBACK_DAYS = 2
const LIMIT = 200

/**
 * Emails the students whose unpaid orders expired.
 *
 * `run_merch_expire()` in SQL expires the rows first and only then calls this route, so a failure
 * here never leaves stock held. The two-day lookback means a dropped request is caught by the next
 * hourly tick; the dedupe key makes every repeat a no-op, so catching up cannot double-send.
 */
export function createMerchExpireHandler({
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
    const authentic = await isWebhookAuthentic(supabaseAdmin, {
      headers: {
        'x-webhook-timestamp': req.headers['x-webhook-timestamp'],
        'x-webhook-signature': req.headers['x-webhook-signature'],
      },
      table: 'merch',
      key: 'expire',
    })
    if (!authentic) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }

    const { data: flag } = await supabaseAdmin
      .from('feature_flags')
      .select('enabled')
      .eq('key', 'merch')
      .maybeSingle()
    if (flag?.enabled !== true) {
      res.status(200).json({ queued: 0, skipped: 'flag-off' })
      return
    }

    const since = new Date(now().getTime() - LOOKBACK_DAYS * 86_400_000).toISOString()
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('merch_orders')
      .select('*')
      .eq('status', 'expired')
      .gte('closed_at', since)
      .order('closed_at', { ascending: false })
      .limit(LIMIT)
    if (ordersError) {
      console.error(`${ROUTE}: could not read expired orders`, ordersError)
      await logError(supabaseAdmin, ROUTE, ordersError, 500)
      res.status(500).json({ error: 'Could not read expired orders' })
      return
    }
    if (!orders?.length) {
      res.status(200).json({ queued: 0, expired: 0 })
      return
    }

    const itemIds = [...new Set(orders.map((order) => order.item_id).filter(Boolean))]
    const { data: items } = itemIds.length
      ? await supabaseAdmin.from('merch_items').select('id, name, pickup_note, payment_instructions').in('id', itemIds)
      : { data: [] }
    const itemsById = new Map((items ?? []).map((item) => [item.id, item]))

    const savedDesign = await loadEmailDesign(supabaseAdmin, MERCH_TEMPLATE_IDS.expired)
    const design = savedDesign ?? systemDesign(MERCH_TEMPLATE_IDS.expired)

    // One address lookup per student, not per order: somebody with two expired orders in the same
    // drop should not cost two auth calls.
    const emails = new Map()
    const queue = []
    for (const order of orders) {
      if (!emails.has(order.user_id)) {
        try {
          emails.set(order.user_id, await getUserEmail(supabaseAdmin, order.user_id))
        } catch (error) {
          emails.set(order.user_id, null)
          console.error(`${ROUTE}: could not read a recipient`, error)
        }
      }
      const email = emails.get(order.user_id)
      if (!email) continue
      const content = merchEmailContent({ event: 'expired', order, item: itemsById.get(order.item_id) ?? null })
      if (!content) continue
      queue.push({
        kind: 'merch',
        to: email,
        subject: content.subject,
        html: inlineCss(renderEmail({ design, content, now: now() })),
        dedupeKey: merchDedupeKey(order.id, 'expired', email),
      })
    }

    if (!queue.length) {
      res.status(200).json({ queued: 0, expired: orders.length, skipped: 'no-address' })
      return
    }

    const { queued, error: queueError } = await enqueue(supabaseAdmin, queue)
    if (queueError) {
      console.error(`${ROUTE}: could not queue expiry emails`, queueError)
      await logError(supabaseAdmin, ROUTE, queueError, 500)
      res.status(500).json({ error: 'Could not queue the expiry emails' })
      return
    }

    res.status(200).json({ queued, expired: orders.length })
  }
}

export default createMerchExpireHandler()
