import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { logError } from '../logError.js'
import { RECEIPT_RETENTION_DAYS } from '../merchRules.js'

const ROUTE = 'merch-receipt'
const BUCKET = 'merch-receipts'
const LINK_SECONDS = 300
const PURGE_LIMIT = 200

/**
 * Two admin-only receipt operations.
 *
 * `link` exists because the bucket is private and a bank screenshot is personal data: the admin gets
 * a five-minute signed URL, not a public path. `purge` is the retention job the exco chose to run by
 * hand from the Orders tab. It deletes the file through the Storage API -- deleting a row from
 * storage.objects does not remove the object itself -- then clears the path but keeps the order.
 */
export function createMerchReceiptHandler({ getClient = getSupabaseAdmin, now = () => new Date() } = {}) {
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

    const op = req.body?.op

    if (op === 'link') {
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : ''
      if (!orderId) {
        res.status(400).json({ error: 'An order id is required.' })
        return
      }
      const { data: order, error: orderError } = await supabaseAdmin
        .from('merch_orders')
        .select('id, order_code, receipt_path')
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
      if (!order.receipt_path) {
        res.status(404).json({ error: 'This order has no receipt' })
        return
      }
      const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(order.receipt_path, LINK_SECONDS)
      if (error || !data?.signedUrl) {
        console.error(`${ROUTE}: could not sign the receipt`, error)
        await logError(supabaseAdmin, ROUTE, error, 500)
        res.status(500).json({ error: 'Could not open the receipt' })
        return
      }
      res.status(200).json({ url: data.signedUrl, expiresIn: LINK_SECONDS })
      return
    }

    if (op === 'purge') {
      const cutoff = new Date(now().getTime() - RECEIPT_RETENTION_DAYS * 86_400_000).toISOString()
      const { data: orders, error: ordersError } = await supabaseAdmin
        .from('merch_orders')
        .select('id, receipt_path')
        .in('status', ['collected', 'cancelled', 'expired'])
        .lt('closed_at', cutoff)
        .not('receipt_path', 'is', null)
        .limit(PURGE_LIMIT)
      if (ordersError) {
        console.error(`${ROUTE}: could not read old receipts`, ordersError)
        await logError(supabaseAdmin, ROUTE, ordersError, 500)
        res.status(500).json({ error: 'Could not read old receipts' })
        return
      }
      if (!orders?.length) {
        res.status(200).json({ purged: 0, remaining: 0 })
        return
      }

      let purged = 0
      let failed = 0
      for (const order of orders) {
        const { error: removeError } = await supabaseAdmin.storage.from(BUCKET).remove([order.receipt_path])
        if (removeError) {
          // Leave the path in place so a later run can retry, rather than pretending the file is gone.
          failed += 1
          continue
        }
        const { error: updateError } = await supabaseAdmin
          .from('merch_orders')
          .update({ receipt_path: null })
          .eq('id', order.id)
        if (updateError) {
          failed += 1
          continue
        }
        purged += 1
      }

      if (failed) await logError(supabaseAdmin, ROUTE, new Error(`${failed} receipt(s) could not be purged`), 500)
      res.status(200).json({ purged, failed })
      return
    }

    res.status(400).json({ error: 'Unknown receipt operation' })
  }
}

export default createMerchReceiptHandler()
