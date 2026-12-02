// The words of each merch email, built from the order row rather than from a template an admin can
// edit. The Email Studio owns the look (email_templates.design); this module owns the facts, because
// an order's code and total must not be restyled or accidentally deleted.
//
// Server-only in practice: it is imported by the two merch handlers and by the Email Studio preview.
// It stays free of window, Supabase and Node built-ins so that preview can run in the browser.

import { newBlock } from './emailDesign.js'
import { formatNaira } from './merchRules.js'

export const MERCH_TEMPLATE_IDS = {
  booked: 'merch_booked',
  paid: 'merch_paid',
  receipt_rejected: 'merch_receipt_rejected',
  ready: 'merch_ready',
  cancelled: 'merch_cancelled_or_expired',
  expired: 'merch_cancelled_or_expired',
}

// A single order can only be in one of these states when it is worth an email. Receipt submitted
// and collected are deliberately silent: one is just a badge on the order page, and the other is
// the end of a conversation that already happened at the table.
export function merchEmailEvent(order) {
  if (!order) return null
  if (order.status === 'booked') return order.reject_reason ? 'receipt_rejected' : 'booked'
  if (order.status === 'paid') return 'paid'
  if (order.status === 'ready') return 'ready'
  if (order.status === 'cancelled') return 'cancelled'
  if (order.status === 'expired') return 'expired'
  return null
}

// The recipient is part of the key on purpose: email_outbox.dedupe_key is unique and enqueue upserts
// with ignoreDuplicates, so a key that identified only the order would collapse a fan-out to one row.
// `occurrence` is for the one event that can legitimately happen twice to the same order: a receipt
// can be rejected, reuploaded and rejected again. Without it the second rejection email is swallowed
// as a duplicate of the first.
export function merchDedupeKey(orderId, event, email, occurrence = '') {
  const suffix = occurrence ? `:${occurrence}` : ''
  return `merch:${orderId}:${event}${suffix}:${email}`
}

function dayLabel(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  // Pinned to Lagos like every other date the Hub shows a student: the server is UTC and the two
  // disagree for five hours a day.
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  }).format(date)
}

function orderLines(order) {
  return [
    `**${order.item_name}** ${order.variant_label ? `— ${order.variant_label}` : ''}`,
    `Quantity: ${order.quantity}`,
    `Total: ${formatNaira(order.total_ngn)}`,
    `Order code: **${order.order_code}**`,
  ].join('\n')
}

function text(value, max = 2000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function merchEmailContent({ event, order, item }) {
  const code = order?.order_code ?? 'your order'
  const name = text(order?.full_name, 120).split(/\s+/)[0] || 'there'
  const orderUrl = `site:/merch/orders/${encodeURIComponent(code)}`
  const pickup = text(item?.pickup_note ?? order?.pickup_note, 2000)
  const instructions = text(item?.payment_instructions ?? order?.payment_instructions, 4000)
  const expiry = dayLabel(order?.expires_at)

  if (event === 'booked') {
    const blocks = [
      { ...newBlock('text'), text: `Thanks, **${name}**. Your merch order is booked.` },
      { ...newBlock('text'), text: orderLines(order) },
    ]
    if (instructions) {
      blocks.push({
        ...newBlock('text'),
        text: `**How to pay**\n${instructions}\n\nPut **${code}** in the transfer narration so the payment can be matched to this order.`,
      })
    } else {
      blocks.push({
        ...newBlock('text'),
        text: `Pay by bank transfer, then upload the receipt. Put **${code}** in the narration so the payment can be matched to this order.`,
      })
    }
    blocks.push({
      ...newBlock('text'),
      text: `Upload a screenshot or PDF of the receipt on your order page.${expiry ? ` Pay before **${expiry}** or the order expires and its stock is released.` : ''}`,
    })
    blocks.push({ ...newBlock('button'), text: 'Upload your receipt →', url: orderUrl })
    return { subject: `Order ${code} booked`, eyebrow: 'NAMMES merch · Booked', blocks }
  }

  if (event === 'paid') {
    const blocks = [
      { ...newBlock('text'), text: `Your payment for **${code}** is confirmed.` },
      { ...newBlock('text'), text: orderLines(order) },
      {
        ...newBlock('text'),
        text: pickup
          ? `**Pickup**\n${pickup}`
          : 'The pickup place and date will appear on your order page when the merch is ready.',
      },
      { ...newBlock('button'), text: 'See your order →', url: orderUrl },
    ]
    return { subject: `Payment confirmed for ${code}`, eyebrow: 'NAMMES merch · Paid', blocks }
  }

  if (event === 'receipt_rejected') {
    const reason = text(order?.reject_reason, 1000) || 'The receipt could not be matched to the payment.'
    const blocks = [
      { ...newBlock('text'), text: `We could not confirm the receipt for **${code}**.` },
      { ...newBlock('quote'), text: reason },
      {
        ...newBlock('text'),
        text: `Upload a new receipt on your order page.${expiry ? ` The order still expires on **${expiry}**.` : ''}`,
      },
      { ...newBlock('button'), text: 'Upload a new receipt →', url: orderUrl },
    ]
    return { subject: `Receipt needs another look — ${code}`, eyebrow: 'NAMMES merch · Action needed', blocks }
  }

  if (event === 'ready') {
    const blocks = [
      { ...newBlock('text'), text: `Your order **${code}** is ready for pickup.` },
      { ...newBlock('text'), text: orderLines(order) },
      pickup
        ? { ...newBlock('text'), text: `**Pickup**\n${pickup}` }
        : { ...newBlock('text'), text: 'Bring your order code to the pickup point.' },
      { ...newBlock('button'), text: 'See your order →', url: orderUrl },
    ]
    return { subject: `${code} is ready for pickup`, eyebrow: 'NAMMES merch · Ready', blocks }
  }

  if (event === 'cancelled') {
    const reason = text(order?.cancel_reason, 1000)
    const blocks = [
      { ...newBlock('text'), text: `Order **${code}** has been cancelled.` },
      ...(reason ? [{ ...newBlock('quote'), text: reason }] : []),
      { ...newBlock('text'), text: 'Any stock held for it has been released. A refund, if one is due, is handled outside the Hub.' },
      { ...newBlock('button'), text: 'See the merch page →', url: 'site:/merch' },
    ]
    return { subject: `Order ${code} cancelled`, eyebrow: 'NAMMES merch · Cancelled', blocks }
  }

  if (event === 'expired') {
    const blocks = [
      {
        ...newBlock('text'),
        text: `Order **${code}** expired because it was not paid in time. The stock held for it has been released.`,
      },
      { ...newBlock('text'), text: orderLines(order) },
      { ...newBlock('text'), text: 'If the item is still on sale, you can book it again from the merch page.' },
      { ...newBlock('button'), text: 'Open the merch page →', url: 'site:/merch' },
    ]
    return { subject: `Order ${code} expired`, eyebrow: 'NAMMES merch · Expired', blocks }
  }

  return null
}
