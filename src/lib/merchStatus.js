import { ORDER_STATUSES } from '../../api/_lib/merchRules.js'

// One label, icon and colour per status, used by the student order page, My orders and every admin
// table. Kept out of the pages so a status renamed in one place cannot look different in another.
// Every icon here must also be in index.html's icon_names= list; merchStatus.test.js checks that.
export const MERCH_STATUS_META = {
  booked: {
    label: 'Booked',
    icon: 'schedule',
    description: 'Waiting for your payment and receipt.',
    badge: 'bg-surface-low text-ink-muted',
  },
  receipt_submitted: {
    label: 'Receipt submitted',
    icon: 'receipt_long',
    description: 'An admin is checking your payment.',
    badge: 'bg-orange-100 text-orange-600',
  },
  paid: {
    label: 'Paid',
    icon: 'check_circle',
    description: 'Payment confirmed.',
    badge: 'bg-success-bg text-success',
  },
  ready: {
    label: 'Ready',
    icon: 'inventory',
    description: 'Ready to be collected.',
    badge: 'bg-orange-500 text-white',
  },
  collected: {
    label: 'Collected',
    icon: 'task_alt',
    description: 'Handed over.',
    badge: 'bg-surface-low text-ink-muted',
  },
  cancelled: {
    label: 'Cancelled',
    icon: 'cancel',
    description: 'This order will not be fulfilled.',
    badge: 'bg-danger-bg text-danger',
  },
  expired: {
    label: 'Expired',
    icon: 'more_time',
    description: 'The payment window passed.',
    badge: 'bg-danger-bg text-danger',
  },
}

export const MERCH_STATUS_ORDER = ORDER_STATUSES

export function statusMeta(status) {
  return MERCH_STATUS_META[status] ?? MERCH_STATUS_META.booked
}

// The one sentence a student needs next, or null when there is nothing for them to do. Cancelling is
// offered separately, because it is available on more states than the primary action is.
export function studentNextStep(order) {
  if (!order) return null
  if (order.status === 'booked') {
    return order.reject_reason
      ? 'Upload a new receipt, or cancel the order.'
      : 'Pay by bank transfer, then upload the receipt.'
  }
  if (order.status === 'receipt_submitted') return 'An admin will confirm the payment. Nothing else is needed from you.'
  if (order.status === 'paid') return 'Your order is confirmed. You will get an email when it is ready.'
  if (order.status === 'ready') return 'Bring your order code to the pickup point.'
  if (order.status === 'collected') return 'This order has been collected. Thank you.'
  if (order.status === 'cancelled') return 'This order was cancelled. Any stock held for it has been released.'
  if (order.status === 'expired') return 'This order expired because it was not paid in time. You can book again if the item is still on sale.'
  return null
}

export function canStudentCancel(status) {
  return status === 'booked' || status === 'receipt_submitted'
}

// What the card and the item page may say, from the same facts. A pre-order with a deadline in the
// past is closed even if an admin forgot to switch the item off; a counted item is sold out only
// when every choice is counted and every count is zero.
export function merchAvailability(item, now = Date.now()) {
  const variants = item?.merch_variants ?? []
  const counted = variants.filter((variant) => variant.stock !== null && variant.stock !== undefined)
  const soldOut = variants.length === 0 || (counted.length === variants.length && variants.every((variant) => variant.stock <= 0))
  const preorderClosed =
    item?.sale_mode === 'preorder' && (!item.preorder_closes_at || Date.parse(item.preorder_closes_at) <= now)
  return {
    soldOut: soldOut || preorderClosed,
    preorderClosed,
    label:
      item?.sale_mode === 'preorder'
        ? preorderClosed
          ? 'Pre-order closed'
          : `Pre-order until ${formatMerchDate(item.preorder_closes_at)}`
        : soldOut
          ? 'Sold out'
          : 'In stock',
  }
}

// Every merchandising date shown to a student or admin is read in Lagos time. The server is UTC,
// and an order that expires at 23:00 Lagos would otherwise display as the next day in a CSV.
export function formatMerchDate(value, withTime = false) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Africa/Lagos',
  }).format(date)
}
