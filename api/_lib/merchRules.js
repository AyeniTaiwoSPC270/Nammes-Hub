// Merch rules shared by the student pages, the admin screens and the server handlers.
//
// This file is pure on purpose (no window, no Supabase, no Node built-ins). The same validation
// runs in the browser form and in the signed-in handler, and the SQL functions in
// supabase/migrations/20261201120000_merch.sql carry the same status list, so a value cannot be
// accepted in one place and refused in another. merchRules.test.js reads that migration and fails
// if the two disagree.

export const ORDER_STATUSES = ['booked', 'receipt_submitted', 'paid', 'ready', 'collected', 'cancelled', 'expired']

export const FINAL_STATUSES = ['collected', 'cancelled', 'expired']

// Statuses that still hold stock and still owe money. `receipt_submitted` counts: the quantity is
// reserved and an admin has not confirmed it yet, so it is exactly the kind of order that must not
// let one account lock up the whole drop.
export const OPEN_UNPAID_STATUSES = ['booked', 'receipt_submitted']

// `from` -> `to`, with who may do it. The SQL transition function only needs the pair; the actor
// column is what stops a student cancelling a paid order through a function call.
export const TRANSITIONS = [
  { from: 'booked', to: 'receipt_submitted', actor: 'student' },
  { from: 'booked', to: 'paid', actor: 'admin' },
  { from: 'receipt_submitted', to: 'paid', actor: 'admin' },
  { from: 'receipt_submitted', to: 'booked', actor: 'admin' },
  { from: 'paid', to: 'ready', actor: 'admin' },
  { from: 'ready', to: 'collected', actor: 'admin' },
  { from: 'booked', to: 'cancelled', actor: 'student' },
  { from: 'receipt_submitted', to: 'cancelled', actor: 'student' },
  { from: 'booked', to: 'cancelled', actor: 'admin' },
  { from: 'receipt_submitted', to: 'cancelled', actor: 'admin' },
  { from: 'paid', to: 'cancelled', actor: 'admin' },
  { from: 'ready', to: 'cancelled', actor: 'admin' },
  { from: 'booked', to: 'expired', actor: 'system' },
]

// The distinct ordered pairs, which is what the database enforces. Kept derived so adding an actor
// to an existing transition cannot make the SQL test fail for no reason.
export const TRANSITION_PAIRS = [...new Set(TRANSITIONS.map((t) => `${t.from}>${t.to}`))].map((key) => {
  const [from, to] = key.split('>')
  return { from, to }
})

export const MAX_QUANTITY = 10
export const MAX_OPEN_UNPAID_ORDERS = 5
export const DEFAULT_UNPAID_EXPIRY_DAYS = 7
export const MAX_UNPAID_EXPIRY_DAYS = 60
export const RECEIPT_RETENTION_DAYS = 60
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024

// Type this to wipe the store. Shared by the Danger zone and the server that honours it, so the two
// cannot drift into disagreeing about what "confirmed" means.
export const MERCH_PURGE_CONFIRMATION = 'DELETE ALL MERCH'

// The storage bucket allows exactly these. A PDF is a receipt too, and a screenshot is usually a
// PNG or a WebP from a phone. The extension is derived from the type, never trusted from the name.
export const RECEIPT_MIME_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

export const ORDER_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const ORDER_CODE_PATTERN = /^NMH-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/

export function isOrderStatus(value) {
  return typeof value === 'string' && ORDER_STATUSES.includes(value)
}

export function isFinalStatus(status) {
  return FINAL_STATUSES.includes(status)
}

export function isOpenUnpaid(status) {
  return OPEN_UNPAID_STATUSES.includes(status)
}

export function canTransition(from, to, actor) {
  if (!isOrderStatus(from) || !isOrderStatus(to)) return false
  return TRANSITIONS.some((t) => t.from === from && t.to === to && (!actor || t.actor === actor))
}

export function isOrderCode(value) {
  return typeof value === 'string' && ORDER_CODE_PATTERN.test(value.trim().toUpperCase())
}

export function normaliseOrderCode(value) {
  return String(value ?? '').trim().toUpperCase()
}

// Nigerian mobile numbers only, because pickup is the one way this order is ever fulfilled. Accepts
// what a student actually types — 0803 123 4567, 0803-123-4567, +234 803 123 4567 — and returns the
// 11-digit local form. Anything else returns '', so a caller can never store a half-cleaned number.
export function normalisePhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  let local = digits
  if (local.length === 13 && local.startsWith('234')) local = `0${local.slice(3)}`
  else if (local.length === 14 && local.startsWith('2340')) local = local.slice(1)
  else if (local.length === 10 && /^[789]/.test(local)) local = `0${local}`
  return /^0[789][01]\d{8}$/.test(local) ? local : ''
}

export function isValidNigerianPhone(value) {
  return normalisePhone(value) !== ''
}

export function cleanText(value, maxLength = 2000) {
  return String(value ?? '').trim().slice(0, maxLength)
}

// Returns a sentence for the student, or null when the booking is valid. The per-person limit is
// counted server-side too; this only catches the obvious case in the form before the round trip.
export function validateBooking({ quantity, fullName, phone, maxPerPerson } = {}) {
  const qty = Number(quantity)
  if (!Number.isInteger(qty) || qty < 1) return 'Choose at least one item.'
  if (qty > MAX_QUANTITY) return `You can book at most ${MAX_QUANTITY} of one item at a time.`
  if (maxPerPerson && qty > maxPerPerson) return `This item is limited to ${maxPerPerson} per person.`
  // Check the raw trimmed length before truncating: slicing first would turn a 121-character name
  // into a valid 120-character one and silently drop the last letter of somebody's name.
  const name = String(fullName ?? '').trim()
  if (name.length < 2) return 'Enter the name the order should be collected under.'
  if (name.length > 120) return 'Keep the name to 120 characters or fewer.'
  if (!isValidNigerianPhone(phone)) return 'Enter a Nigerian mobile number, for example 0803 123 4567.'
  return null
}

export function computeExpiresAt(bookedAt, days = DEFAULT_UNPAID_EXPIRY_DAYS) {
  const start = bookedAt instanceof Date ? bookedAt.getTime() : Date.parse(bookedAt)
  if (!Number.isFinite(start)) return null
  // `Number(0) || 7` would quietly turn a hand-edited zero into the default week. A zero-day expiry
  // is not a useful setting either, so it clamps to one day rather than falling back.
  const requested = Number(days)
  const span = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), MAX_UNPAID_EXPIRY_DAYS)
    : DEFAULT_UNPAID_EXPIRY_DAYS
  return new Date(start + span * 86_400_000).toISOString()
}

export function isOrderExpired(order, now = Date.now()) {
  if (!order || order.status !== 'booked' || !order.expires_at) return false
  const at = Date.parse(order.expires_at)
  return Number.isFinite(at) && at <= now
}

// Naira, grouped, no decimals: the schema stores whole naira and the admin matches a transfer
// against a whole amount. Written by hand so the result does not change with the host's ICU data.
export function formatNaira(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '₦0'
  const whole = Math.round(Math.abs(amount))
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${amount < 0 ? '-' : ''}₦${grouped}`
}

export function isValidReceiptFile(file) {
  if (!file) return false
  const kind = RECEIPT_MIME_TYPES[file.type]
  return Boolean(kind) && Number(file.size) > 0 && Number(file.size) <= MAX_RECEIPT_BYTES
}

// CSV cells are quoted only when they need it, but a leading =, +, - or @ is always prefixed with an
// apostrophe. Excel and Sheets treat those as formulas, and an item name or a student's name is
// admin/student-authored text that must not execute in the spreadsheet the exco opens.
export function csvCell(value) {
  let text = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

export function toCsv(header, rows) {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
}

// Paid quantity per item and variant, ready for the tailor. Paid, ready and collected all count:
// once the money is confirmed the item has to be produced whether or not it has been handed over.
export function productionRows(orders) {
  const groups = new Map()
  for (const order of orders ?? []) {
    if (!['paid', 'ready', 'collected'].includes(order.status)) continue
    const key = `${order.item_name}\u0000${order.variant_label}`
    const found = groups.get(key) ?? { item_name: order.item_name, variant_label: order.variant_label, quantity: 0 }
    found.quantity += Number(order.quantity) || 0
    groups.set(key, found)
  }
  return [...groups.values()].sort(
    (a, b) => a.item_name.localeCompare(b.item_name) || a.variant_label.localeCompare(b.variant_label),
  )
}

export function buildProductionCsv(orders) {
  const rows = productionRows(orders).map((row) => [row.item_name, row.variant_label, row.quantity])
  return toCsv(['Item', 'Variant', 'Quantity'], rows)
}

// The handover table: only orders that are due to be collected, by the name the student gave.
export function buildPickupCsv(orders) {
  const rows = (orders ?? [])
    .filter((order) => ['paid', 'ready'].includes(order.status))
    .sort(
      (a, b) =>
        String(a.full_name).localeCompare(String(b.full_name)) ||
        String(a.order_code).localeCompare(String(b.order_code)),
    )
    .map((order) => [
      order.order_code,
      order.full_name,
      order.phone,
      order.item_name,
      order.variant_label,
      order.quantity,
      order.status,
    ])
  return toCsv(['Order code', 'Name', 'Phone', 'Item', 'Variant', 'Quantity', 'Status'], rows)
}

export function buildAllOrdersCsv(orders) {
  const rows = (orders ?? [])
    .slice()
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map((order) => [
      order.order_code,
      order.created_at,
      order.status,
      order.full_name,
      order.phone,
      order.item_name,
      order.variant_label,
      order.quantity,
      order.total_ngn,
      order.receipt_submitted_at,
      order.paid_at,
      order.ready_at,
      order.collected_at,
      order.expires_at,
      order.cancel_reason,
      order.reject_reason,
    ])
  return toCsv(
    [
      'Order code',
      'Booked at',
      'Status',
      'Name',
      'Phone',
      'Item',
      'Variant',
      'Quantity',
      'Total (NGN)',
      'Receipt submitted at',
      'Paid at',
      'Ready at',
      'Collected at',
      'Expires at',
      'Cancel reason',
      'Reject reason',
    ],
    rows,
  )
}

// One order as the admin's counters want it: every status a variant can be sitting in.
export function variantCounts(orders, itemId, variantId) {
  const counts = { booked: 0, receipt_submitted: 0, paid: 0, ready: 0, collected: 0 }
  for (const order of orders ?? []) {
    if (order.item_id !== itemId || order.variant_id !== variantId) continue
    if (counts[order.status] == null) continue
    counts[order.status] += Number(order.quantity) || 0
  }
  return counts
}
