// Supabase wiring for merch: the public storefront, a student's orders, the admin screens and the
// three server actions that need a secret (a signed receipt link, the retention purge, and the email
// enqueue). Reads are the anon/authenticated client under RLS; everything that changes an order goes
// through a SQL function, so this file never writes merch_orders directly.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import {
  RECEIPT_MIME_TYPES,
  isOrderCode,
  isValidReceiptFile,
  normaliseOrderCode,
  normalisePhone,
} from '../../api/_lib/merchRules.js'

export const MERCH_IMAGES_BUCKET = 'merch-images'
export const MERCH_RECEIPTS_BUCKET = 'merch-receipts'

function one(data) {
  // PostgREST has returned a single object for a composite-returning function in every version this
  // project has used, but a one-element array is also valid. Accepting both keeps the pages out of
  // the business of knowing which.
  return Array.isArray(data) ? (data[0] ?? null) : (data ?? null)
}

function randomName() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

// ---------- Feature flag ----------

export function useMerchFlag() {
  const { data } = useQuery({
    queryKey: ['feature_flags', 'merch'],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('feature_flags')
        .select('enabled')
        .eq('key', 'merch')
        .maybeSingle()
      // Fail open like the calendar: an unreachable flag table must not hide a working page. The seed
      // is false, so "on" is still a deliberate act.
      if (error) return true
      return row?.enabled ?? true
    },
  })
  return data !== false
}

// ---------- Items ----------

const ITEM_COLUMNS = 'id, name, description, image_paths, sale_mode, price_ngn, preorder_closes_at, max_per_person, unpaid_expiry_days, payment_instructions, pickup_note, status, sort_order, created_at, merch_variants(*)'

export async function fetchMerchItems() {
  const { data, error } = await supabase
    .from('merch_items')
    .select(ITEM_COLUMNS)
    .eq('status', 'live')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((item) => ({
    ...item,
    merch_variants: [...(item.merch_variants ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
  }))
}

export function useMerchItemsQuery(enabled = true) {
  return useQuery({ queryKey: ['merch', 'items'], queryFn: fetchMerchItems, enabled })
}

export async function fetchMerchItem(id) {
  const { data, error } = await supabase.from('merch_items').select(ITEM_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    ...data,
    merch_variants: [...(data.merch_variants ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
  }
}

export function useMerchItemQuery(id) {
  return useQuery({ queryKey: ['merch', 'item', id], queryFn: () => fetchMerchItem(id), enabled: Boolean(id) })
}

// Admins see drafts and closed items too. Kept separate from fetchMerchItems so the public query
// cannot accidentally be reused with the admin's wider read.
export async function fetchMerchAdminItems() {
  const { data, error } = await supabase
    .from('merch_items')
    .select(ITEM_COLUMNS)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((item) => ({
    ...item,
    merch_variants: [...(item.merch_variants ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
  }))
}

export function useMerchAdminItemsQuery() {
  return useQuery({ queryKey: ['merch', 'admin-items'], queryFn: fetchMerchAdminItems })
}

/**
 * The short link a merch item travels as.
 *
 * `/m/<id>` is rewritten to the preview handler, which gives a chat app the Open Graph tags and a
 * browser a redirect to the item page. Sharing `/merch/<id>` instead would preview as a bare link:
 * the app shell cannot carry per-item tags for a crawler that does not run JavaScript.
 */
export function merchSharePath(id) {
  return `/m/${encodeURIComponent(id)}`
}

export function merchImageUrl(path) {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  return supabase.storage.from(MERCH_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export async function uploadMerchImage(file, folder) {
  if (!file || !IMAGE_TYPES.includes(file.type)) throw new Error('Use a JPEG, PNG or WebP photo.')
  if (file.size > 5 * 1024 * 1024) throw new Error('Keep each photo under 5 MB.')
  const ext = RECEIPT_MIME_TYPES[file.type]
  const path = `${folder || randomName()}/${randomName()}.${ext}`
  const { error } = await supabase.storage.from(MERCH_IMAGES_BUCKET).upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

export async function removeMerchImages(paths) {
  if (!paths?.length) return
  await supabase.storage.from(MERCH_IMAGES_BUCKET).remove(paths) // best effort
}

// ---------- Student orders ----------

export async function fetchMyMerchOrders(userId) {
  if (!userId) return []
  const { data, error } = await supabase
    .from('merch_orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

export function useMyMerchOrdersQuery(userId) {
  return useQuery({
    queryKey: ['merch', 'my-orders', userId],
    queryFn: () => fetchMyMerchOrders(userId),
    enabled: Boolean(userId),
  })
}

export async function fetchMerchOrder(code) {
  if (!isOrderCode(code)) throw new Error('That order code does not look right.')
  const { data, error } = await supabase
    .from('merch_orders')
    .select('*')
    .eq('order_code', normaliseOrderCode(code))
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  // The item is needed for the admin-written payment instructions and pickup note. The policy on
  // merch_items lets the student read an item they have an order on even after it is closed.
  const { data: item } = await supabase
    .from('merch_items')
    .select('id, name, payment_instructions, pickup_note')
    .eq('id', data.item_id)
    .maybeSingle()
  return { order: data, item: item ?? null }
}

export function useMerchOrderQuery(code) {
  return useQuery({
    queryKey: ['merch', 'order', normaliseOrderCode(code)],
    queryFn: () => fetchMerchOrder(code),
    enabled: Boolean(code),
  })
}

export async function bookMerch({ itemId, variantId, quantity, fullName, phone }) {
  const { data, error } = await supabase.rpc('merch_book', {
    p_item_id: itemId,
    p_variant_id: variantId,
    p_quantity: quantity,
    p_full_name: fullName.trim(),
    p_phone: normalisePhone(phone),
  })
  if (error) throw new Error(error.message)
  const row = one(data)
  if (!row) throw new Error('The booking did not complete. Try again.')
  // Ask for the booking email here rather than in the page, so every caller gets it. The server
  // derives the event from the row, and a failure is swallowed: the order exists either way.
  await notifyMerchOrder(row.id)
  return row
}

export async function submitMerchReceipt({ order, userId, file }) {
  if (!isValidReceiptFile(file)) throw new Error('Upload a JPEG, PNG, WebP or PDF under 5 MB.')
  const ext = RECEIPT_MIME_TYPES[file.type]
  const path = `${userId}/${order.id}/${randomName()}.${ext}`
  const upload = await supabase.storage.from(MERCH_RECEIPTS_BUCKET).upload(path, file, { contentType: file.type })
  if (upload.error) throw upload.error

  const { data, error } = await supabase.rpc('merch_submit_receipt', {
    p_order_id: order.id,
    p_path: path,
  })
  if (error) {
    // The upload succeeded but the row did not remember it. Deleting it now is the only way to avoid
    // an orphaned bank screenshot in the bucket that no screen will ever offer to remove.
    await supabase.storage.from(MERCH_RECEIPTS_BUCKET).remove([path])
    throw new Error(error.message)
  }

  const previous = order.receipt_path
  if (previous && previous !== path) {
    await supabase.storage.from(MERCH_RECEIPTS_BUCKET).remove([previous]) // best effort
  }
  return one(data)
}

export async function cancelMerchOrder(orderId, reason = null) {
  const { data, error } = await supabase.rpc('merch_cancel', { p_order_id: orderId, p_reason: reason })
  if (error) throw new Error(error.message)
  await notifyMerchOrder(orderId)
  return one(data)
}

// ---------- Admin orders ----------

export async function fetchMerchAdminOrders() {
  const { data, error } = await supabase
    .from('merch_orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) throw error
  return data ?? []
}

export function useMerchAdminOrdersQuery() {
  return useQuery({ queryKey: ['merch', 'admin-orders'], queryFn: fetchMerchAdminOrders })
}

export async function confirmMerchPaid(orderId, note = null) {
  const { data, error } = await supabase.rpc('merch_confirm_paid', { p_order_id: orderId, p_note: note })
  if (error) throw new Error(error.message)
  await notifyMerchOrder(orderId)
  return one(data)
}

export async function setMerchOrderNote(orderId, note) {
  const { data, error } = await supabase.rpc('merch_set_note', { p_order_id: orderId, p_note: note })
  if (error) throw new Error(error.message)
  return one(data)
}

export async function rejectMerchReceipt(orderId, reason) {
  const { data, error } = await supabase.rpc('merch_reject_receipt', { p_order_id: orderId, p_reason: reason })
  if (error) throw new Error(error.message)
  await notifyMerchOrder(orderId)
  return one(data)
}

export async function markMerchReady(orderId) {
  const { data, error } = await supabase.rpc('merch_set_ready', { p_order_id: orderId })
  if (error) throw new Error(error.message)
  await notifyMerchOrder(orderId)
  return one(data)
}

export async function markMerchCollected(orderId) {
  const { data, error } = await supabase.rpc('merch_set_collected', { p_order_id: orderId })
  if (error) throw new Error(error.message)
  await notifyMerchOrder(orderId)
  return one(data)
}

export async function markManyMerchReady(orderIds) {
  const results = []
  for (const orderId of orderIds) results.push(await markMerchReady(orderId))
  return results
}

export async function deleteMerchItem(itemId) {
  const { error } = await supabase.from('merch_items').delete().eq('id', itemId)
  if (error) {
    if (error.code === '23503') throw new Error('This item already has orders, so it cannot be deleted. Close it instead.')
    throw error
  }
}

// ---------- Saving an item ----------

function itemPayload(item) {
  return {
    name: item.name.trim(),
    description: item.description?.trim() ?? '',
    image_paths: item.image_paths ?? [],
    sale_mode: item.sale_mode,
    price_ngn: Number(item.price_ngn),
    preorder_closes_at: item.sale_mode === 'preorder' ? item.preorder_closes_at || null : null,
    max_per_person: item.max_per_person ? Number(item.max_per_person) : null,
    unpaid_expiry_days: Number(item.unpaid_expiry_days) || 7,
    payment_instructions: item.payment_instructions?.trim() ?? '',
    pickup_note: item.pickup_note?.trim() ?? '',
    status: item.status,
    sort_order: Number(item.sort_order) || 0,
  }
}

function variantPayload(variant, index) {
  return {
    label: variant.label.trim(),
    stock: variant.stock === '' || variant.stock == null ? null : Number(variant.stock),
    sort_order: Number(variant.sort_order ?? index),
  }
}

/**
 * Creates or updates an item and its variants.
 *
 * Variants are not replaced wholesale: an order points at a variant id, so deleting and re-inserting
 * one would either fail the foreign key or orphan the order's stock. Existing rows keep their ids;
 * a removed variant that has orders is refused before anything is written.
 */
export async function saveMerchItem({ item, variants }) {
  if (!item.name?.trim()) throw new Error('Give the item a name.')
  if (!Number.isInteger(Number(item.price_ngn)) || Number(item.price_ngn) < 0) {
    throw new Error('Enter a whole-naira price.')
  }
  if (item.sale_mode === 'preorder' && !item.preorder_closes_at) {
    throw new Error('A pre-order needs a deadline.')
  }

  const cleaned = (variants ?? [])
    .map((variant, index) => ({ ...variantPayload(variant, index), id: variant.id || null }))
    .filter((variant) => variant.label)
  // The editor keeps one row, but an item that somehow has none still needs somewhere for an order
  // to point. The schema's "an item with no choices gets Standard" is honoured here, not assumed.
  if (!cleaned.length) {
    cleaned.push({
      id: null,
      label: 'Standard',
      stock: item.sale_mode === 'stock' ? 0 : null,
      sort_order: 0,
    })
  }
  if (item.sale_mode === 'stock' && cleaned.some((variant) => variant.stock == null)) {
    throw new Error('Every choice needs a stock count.')
  }

  let itemId = item.id
  if (itemId) {
    const { error } = await supabase.from('merch_items').update(itemPayload(item)).eq('id', itemId)
    if (error) throw error
  } else {
    const { data, error } = await supabase.from('merch_items').insert(itemPayload(item)).select('id').single()
    if (error) throw error
    itemId = data.id
  }

  const { data: existingRows, error: existingError } = await supabase
    .from('merch_variants')
    .select('id')
    .eq('item_id', itemId)
  if (existingError) throw existingError
  const existingIds = new Set((existingRows ?? []).map((row) => row.id))
  const keptIds = new Set(cleaned.filter((variant) => variant.id).map((variant) => variant.id))
  const removedIds = [...existingIds].filter((id) => !keptIds.has(id))

  if (removedIds.length) {
    const { data: used, error: usedError } = await supabase
      .from('merch_orders')
      .select('variant_id')
      .in('variant_id', removedIds)
      .limit(1)
    if (usedError) throw usedError
    if (used?.length) throw new Error('A choice that already has orders cannot be removed. Close the item instead.')
  }

  for (const variant of cleaned) {
    const payload = { item_id: itemId, label: variant.label, stock: variant.stock, sort_order: variant.sort_order }
    if (variant.id) {
      const { error } = await supabase.from('merch_variants').update(payload).eq('id', variant.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('merch_variants').insert(payload)
      if (error) throw error
    }
  }
  if (removedIds.length) {
    const { error } = await supabase.from('merch_variants').delete().in('id', removedIds)
    if (error) throw error
  }

  return itemId
}

// ---------- Server actions ----------

async function postMerchAction(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Sign in again to continue.')
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload?.error || 'That did not work. Try again.')
  return payload
}

/** A five-minute link to a private receipt. Admin only; the server checks again. */
export function fetchMerchReceiptLink(orderId) {
  return postMerchAction('/api/merch-receipt', { op: 'link', orderId })
}

/** Deletes receipts attached to orders closed more than 60 days ago. Admin only. */
export function purgeMerchReceipts() {
  return postMerchAction('/api/merch-receipt', { op: 'purge' })
}

/**
 * Wipes the whole store: items, orders, queued emails, audit rows, uploaded files and the flag.
 * Admin only, and the server demands the typed phrase again rather than trusting a boolean.
 */
export function purgeAllMerch(confirm) {
  return postMerchAction('/api/merch-purge', { confirm })
}

/**
 * Asks the server to queue the email for an order's current status.
 *
 * Deliberately best effort: the status change already succeeded, and a failed email must not make
 * the admin think the confirmation or the cancellation did not happen. The dedupe key makes a retry
 * safe, so a later page load that calls this again is harmless.
 */
export async function notifyMerchOrder(orderId) {
  try {
    await postMerchAction('/api/merch-notify', { orderId })
  } catch {
    // Notification is not the transaction.
  }
}

export function invalidateMerch(queryClient) {
  queryClient.invalidateQueries({ queryKey: ['merch'] })
  queryClient.invalidateQueries({ queryKey: ['admin', 'inbox'] })
}

// ---------- Mutation hooks ----------

export function useMerchBookingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: bookMerch,
    onSuccess: () => invalidateMerch(queryClient),
  })
}

export function useMerchReceiptMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: submitMerchReceipt,
    onSuccess: () => invalidateMerch(queryClient),
  })
}

export function useMerchCancelMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ orderId, reason }) => cancelMerchOrder(orderId, reason ?? null),
    onSuccess: () => invalidateMerch(queryClient),
  })
}
