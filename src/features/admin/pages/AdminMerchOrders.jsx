import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  useMerchAdminItemsQuery,
  useMerchAdminOrdersQuery,
  confirmMerchPaid,
  rejectMerchReceipt,
  markMerchReady,
  markManyMerchReady,
  markMerchCollected,
  cancelMerchOrder,
  setMerchOrderNote,
  fetchMerchReceiptLink,
  purgeMerchReceipts,
  invalidateMerch,
} from '../../../data/merch'
import {
  buildAllOrdersCsv,
  buildPickupCsv,
  buildProductionCsv,
  formatNaira,
  variantCounts,
} from '../../../../api/_lib/merchRules'
import { MERCH_STATUS_ORDER, formatMerchDate, statusMeta } from '../../../lib/merchStatus'
import { downloadTextFile } from '../../../lib/downloadFile'
import { useToast } from '../../../lib/ToastContext'
import MerchStatusBadge from '../../../components/merch/MerchStatusBadge'
import Button from '../../../components/ui/Button'
import ErrorState from '../../../components/ui/ErrorState'
import { SkeletonTable } from '../../../components/ui/Skeleton'

function matches(order, term) {
  const query = term.trim().toLowerCase()
  if (!query) return true
  const digits = query.replace(/\D/g, '')
  return (
    order.order_code.toLowerCase().includes(query) ||
    order.full_name.toLowerCase().includes(query) ||
    (digits.length > 0 && order.phone.includes(digits))
  )
}

function ExportButtons({ orders }) {
  const toast = useToast()
  const stamp = new Date().toISOString().slice(0, 10)

  const save = (filename, csv) => {
    if (!orders.length) {
      toast.error('There are no orders to export yet.')
      return
    }
    downloadTextFile(filename, `\uFEFF${csv}`)
    toast.success('Export downloaded.')
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        size="sm"
        onClick={() => save(`merch-production-${stamp}.csv`, buildProductionCsv(orders))}
      >
        Production list
      </Button>
      <Button variant="secondary" size="sm" onClick={() => save(`merch-pickup-${stamp}.csv`, buildPickupCsv(orders))}>
        Pickup list
      </Button>
      <Button variant="secondary" size="sm" onClick={() => save(`merch-orders-${stamp}.csv`, buildAllOrdersCsv(orders))}>
        All orders
      </Button>
    </div>
  )
}

export default function AdminMerchOrders() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const ordersQuery = useMerchAdminOrdersQuery()
  const itemsQuery = useMerchAdminItemsQuery()

  // The admin bell links straight to the receipt queue: ?tab=orders&status=receipt_submitted.
  const [searchParams] = useSearchParams()
  const paramStatus = searchParams.get('status')
  const [status, setStatus] = useState(MERCH_STATUS_ORDER.includes(paramStatus) ? paramStatus : 'all')
  const [itemId, setItemId] = useState('all')
  const [variant, setVariant] = useState('all')
  // The admin palette links here with ?q=<order code>, so the row the admin picked is already the
  // only one in the list. It is component state afterwards: typing must not rewrite the URL.
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  // Navigating from the palette while already on this screen updates the param, not the component,
  // so the filter follows it. Typing only changes local state and never writes the URL back.
  useEffect(() => {
    const incoming = searchParams.get('q')
    if (incoming != null) setSearch(incoming)
  }, [searchParams])
  const [mode, setMode] = useState('manage')
  const [selected, setSelected] = useState(() => new Set())
  const [detailId, setDetailId] = useState(null)
  const [action, setAction] = useState(null)
  const [actionText, setActionText] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const orders = ordersQuery.data ?? []
  const items = itemsQuery.data ?? []
  const variants = [...new Set(orders.map((order) => order.variant_label).filter(Boolean))].sort()

  const filtered = orders.filter((order) => {
    if (status !== 'all' && order.status !== status) return false
    if (itemId !== 'all' && order.item_id !== itemId) return false
    if (variant !== 'all' && order.variant_label !== variant) return false
    return matches(order, search)
  })

  // The collection box deliberately ignores the manage-mode filters: those selects are hidden in
  // this mode, and a leftover status filter would silently hide the order at the handover table.
  const collectionResults =
    mode === 'collect' && search.trim() ? orders.filter((order) => matches(order, search)).slice(0, 12) : []
  const detail = orders.find((order) => order.id === detailId) ?? null

  const refresh = () => {
    invalidateMerch(queryClient)
    queryClient.invalidateQueries({ queryKey: ['merch', 'admin-orders'] })
  }

  const run = async (work, message) => {
    setBusy(true)
    try {
      await work()
      refresh()
      toast.success(message)
      setAction(null)
      setActionText('')
      return true
    } catch (error) {
      toast.error(error.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const startAction = (kind, seed = '') => {
    setAction(kind)
    setActionText(seed)
  }

  const confirmPaid = (order) =>
    run(
      () => confirmMerchPaid(order.id, actionText.trim() || null),
      'Payment confirmed. The student has been emailed.',
    )

  const rejectReceipt = (order) => {
    if (!actionText.trim()) {
      toast.error('Give the student a reason.')
      return
    }
    run(() => rejectMerchReceipt(order.id, actionText.trim()), 'Receipt rejected. The student has been emailed.')
  }

  const cancelOrder = (order) => {
    if (!actionText.trim()) {
      toast.error('Give a reason for cancelling.')
      return
    }
    run(() => cancelMerchOrder(order.id, actionText.trim()), 'Order cancelled and stock released.')
  }

  const openReceipt = async (order) => {
    const popup = window.open('', '_blank')
    try {
      const { url } = await fetchMerchReceiptLink(order.id)
      if (!popup) throw new Error('Allow pop-ups for this site to open the receipt.')
      popup.opener = null
      popup.location.href = url
    } catch (error) {
      popup?.close()
      toast.error(error.message)
    }
  }

  const saveNote = (order) =>
    run(async () => {
      await setMerchOrderNote(order.id, noteDraft)
    }, 'Note saved.')

  const purgeReceipts = async () => {
    if (!window.confirm('Delete receipt files for orders closed more than 60 days ago? The order records stay.')) return
    setBusy(true)
    try {
      const result = await purgeMerchReceipts()
      toast.success(
        `${result.purged} receipt${result.purged === 1 ? '' : 's'} deleted${result.failed ? `, ${result.failed} could not be` : ''}.`,
      )
      refresh()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleSelected = (order) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(order.id)) next.delete(order.id)
      else next.add(order.id)
      return next
    })
  }

  const bulkReady = async () => {
    const ids = [...selected].filter((id) => orders.find((order) => order.id === id)?.status === 'paid')
    if (!ids.length) {
      toast.error('Select at least one paid order.')
      return
    }
    setBusy(true)
    try {
      await markManyMerchReady(ids)
      setSelected(new Set())
      refresh()
      toast.success(`${ids.length} order${ids.length === 1 ? '' : 's'} marked ready. Students have been emailed.`)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  // Deliberately not gated by the merch flag. The switch stops the public storefront; an admin must
  // still be able to confirm and hand over orders after it is turned off.
  if (ordersQuery.isPending || itemsQuery.isPending) return <SkeletonTable columns={6} rows={6} />
  if (ordersQuery.isError || itemsQuery.isError) {
    return <ErrorState message="The orders could not be loaded." onRetry={() => ordersQuery.refetch()} />
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('manage')}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${mode === 'manage' ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline'}`}
          >
            Manage
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('collect')
              setDetailId(null)
            }}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${mode === 'collect' ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline'}`}
          >
            Collection mode
          </button>
        </div>
        <ExportButtons orders={orders} />
      </div>

      {mode === 'collect' ? (
        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <h2 className="text-lg font-bold text-ink-900">Handover table</h2>
          <p className="text-sm text-ink-muted">Type an order code, a name or a phone number.</p>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="NMH-7K3Q, Ada, 0803…"
            autoComplete="off"
            className="mt-3 w-full rounded-md border border-hairline bg-surface px-4 py-3 text-lg text-ink focus:border-brand focus:outline-none"
          />
          <div className="mt-4 flex flex-col gap-3">
            {!search.trim() ? (
              <p className="text-sm text-ink-muted">Start typing to find an order.</p>
            ) : collectionResults.length ? (
              collectionResults.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-surface-low p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink-900">{order.order_code}</span>
                      <MerchStatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 font-bold text-ink-900">{order.full_name}</p>
                    <p className="text-sm text-ink-muted">
                      {order.item_name} — {order.variant_label} · {order.quantity} · {order.phone}
                    </p>
                  </div>
                  {order.status === 'ready' ? (
                    <Button
                      size="sm"
                      loading={busy}
                      onClick={() => run(() => markMerchCollected(order.id), 'Marked collected.')}
                    >
                      Mark collected
                    </Button>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      {order.status === 'paid' ? 'Mark it ready before handing over.' : statusMeta(order.status).label}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-sm text-ink-muted">No order matches that.</p>
            )}
          </div>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 rounded-lg border border-hairline bg-surface p-4 shadow-md">
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
              Search
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Code, name or phone"
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
              Status
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              >
                <option value="all">All</option>
                {MERCH_STATUS_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {statusMeta(value).label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
              Item
              <select
                value={itemId}
                onChange={(event) => setItemId(event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              >
                <option value="all">All</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
              Choice
              <select
                value={variant}
                onChange={(event) => setVariant(event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              >
                <option value="all">All</option>
                {variants.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand/30 bg-surface-low px-4 py-3">
              <p className="text-sm font-semibold text-ink">{selected.size} selected</p>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
                <Button size="sm" loading={busy} onClick={bulkReady}>
                  Mark selected ready
                </Button>
              </div>
            </div>
          )}

          {detail && (
            <section className="rounded-lg border border-brand/40 bg-surface p-5 shadow-md">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono text-xl font-bold text-ink-900">{detail.order_code}</h2>
                    <MerchStatusBadge status={detail.status} />
                  </div>
                  <p className="mt-1 text-sm text-ink-muted">
                    Booked {formatMerchDate(detail.created_at, true)}
                    {detail.expires_at ? ` · expires ${formatMerchDate(detail.expires_at, true)}` : ''}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDetailId(null)
                    setAction(null)
                  }}
                >
                  Close
                </Button>
              </div>

              <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_300px]">
                <div className="flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Student</p>
                      <p className="font-bold text-ink-900">{detail.full_name}</p>
                      <a href={`tel:${detail.phone}`} className="text-sm font-semibold text-brand hover:underline">
                        {detail.phone}
                      </a>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Item</p>
                      <p className="font-bold text-ink-900">{detail.item_name}</p>
                      <p className="text-sm text-ink-muted">
                        {detail.variant_label} · {detail.quantity} × {formatNaira(detail.unit_price_ngn)}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
                        Expected amount
                      </p>
                      <p className="font-mono text-3xl font-bold text-brand-orange">{formatNaira(detail.total_ngn)}</p>
                      <p className="text-xs text-ink-muted">
                        Match the transfer against this and the code in the narration — not the screenshot alone.
                      </p>
                    </div>
                  </div>

                  {detail.reject_reason && (
                    <p className="rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
                      Last rejection: {detail.reject_reason}
                    </p>
                  )}
                  {detail.cancel_reason && (
                    <p className="rounded-md border border-hairline bg-surface-low p-3 text-sm text-ink-muted">
                      Cancelled: {detail.cancel_reason}
                    </p>
                  )}

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Receipt</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {detail.receipt_path ? (
                        <>
                          <p className="text-sm text-ink-muted">
                            Uploaded{' '}
                            {detail.receipt_submitted_at
                              ? formatMerchDate(detail.receipt_submitted_at, true)
                              : 'earlier'}
                          </p>
                          <Button variant="secondary" size="sm" onClick={() => openReceipt(detail)}>
                            Open receipt (5 min link)
                          </Button>
                        </>
                      ) : (
                        <p className="text-sm text-ink-muted">No receipt uploaded.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted" htmlFor="merch-admin-note">
                      Admin note
                    </label>
                    <textarea
                      id="merch-admin-note"
                      rows={2}
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      placeholder="What the next admin needs to know"
                      className="mt-1 w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2"
                      loading={busy}
                      onClick={() => saveNote(detail)}
                    >
                      Save note
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 rounded-md bg-surface-low p-4">
                  <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Actions</p>
                  {(detail.status === 'booked' || detail.status === 'receipt_submitted') && (
                    <Button size="sm" onClick={() => startAction('confirm')}>
                      Confirm paid
                    </Button>
                  )}
                  {detail.status === 'receipt_submitted' && (
                    <Button variant="secondary" size="sm" onClick={() => startAction('reject')}>
                      Reject receipt
                    </Button>
                  )}
                  {detail.status === 'paid' && (
                    <Button
                      size="sm"
                      loading={busy}
                      onClick={() => run(() => markMerchReady(detail.id), 'Marked ready. The student has been emailed.')}
                    >
                      Mark ready
                    </Button>
                  )}
                  {detail.status === 'ready' && (
                    <Button
                      size="sm"
                      loading={busy}
                      onClick={() => run(() => markMerchCollected(detail.id), 'Marked collected.')}
                    >
                      Mark collected
                    </Button>
                  )}
                  {['booked', 'receipt_submitted', 'paid', 'ready'].includes(detail.status) && (
                    <Button variant="destructive" size="sm" onClick={() => startAction('cancel')}>
                      Cancel order
                    </Button>
                  )}

                  {action && (
                    <div className="mt-2 flex flex-col gap-2">
                      <label className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
                        {action === 'confirm'
                          ? detail.status === 'booked'
                            ? 'How was it paid? (required)'
                            : 'Note (optional)'
                          : action === 'reject'
                            ? 'Why was it rejected? (emailed)'
                            : 'Why cancel? (required)'}
                      </label>
                      <textarea
                        rows={3}
                        value={actionText}
                        onChange={(event) => setActionText(event.target.value)}
                        className="w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          loading={busy}
                          onClick={() =>
                            action === 'confirm'
                              ? confirmPaid(detail)
                              : action === 'reject'
                                ? rejectReceipt(detail)
                                : cancelOrder(detail)
                          }
                        >
                          {action === 'confirm' ? 'Confirm paid' : action === 'reject' ? 'Reject receipt' : 'Cancel order'}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setAction(null)}>
                          Back
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="overflow-x-auto rounded-md border border-hairline">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-surface-low text-xs uppercase tracking-[.05em] text-ink-muted">
                <tr>
                  <th className="px-3 py-2.5"> </th>
                  <th className="px-3 py-2.5">Order</th>
                  <th className="px-3 py-2.5">Student</th>
                  <th className="px-3 py-2.5">Item</th>
                  <th className="px-3 py-2.5">Total</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5"> </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr key={order.id} className="border-t border-hairline">
                    <td className="px-3 py-3">
                      {order.status === 'paid' ? (
                        <input
                          type="checkbox"
                          checked={selected.has(order.id)}
                          onChange={() => toggleSelected(order)}
                          aria-label={`Select ${order.order_code}`}
                        />
                      ) : null}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-ink-900">
                      {order.order_code}
                      {order.receipt_path && order.status === 'receipt_submitted' && (
                        <span className="ml-2 rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          receipt
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-ink-900">{order.full_name}</p>
                      <p className="text-xs text-ink-muted">{order.phone}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-ink">{order.item_name}</p>
                      <p className="text-xs text-ink-muted">
                        {order.variant_label} · {order.quantity}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-mono text-ink">{formatNaira(order.total_ngn)}</td>
                    <td className="px-3 py-3">
                      <MerchStatusBadge status={order.status} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDetailId(order.id)
                          setAction(null)
                          setNoteDraft(order.admin_note ?? '')
                        }}
                      >
                        Open
                      </Button>
                    </td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-ink-muted">
                      No orders match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink-900">Counters</h2>
                <p className="text-sm text-ink-muted">Booked, submitted, paid and collected quantities per choice.</p>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-[.05em] text-ink-muted">
                  <tr>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Choice</th>
                    <th className="py-2 pr-3">Booked</th>
                    <th className="py-2 pr-3">Receipt</th>
                    <th className="py-2 pr-3">Paid</th>
                    <th className="py-2 pr-3">Ready</th>
                    <th className="py-2 pr-3">Collected</th>
                    <th className="py-2">Stock left</th>
                  </tr>
                </thead>
                <tbody>
                  {items.flatMap((item) =>
                    (item.merch_variants ?? []).map((choice) => {
                      const counts = variantCounts(orders, item.id, choice.id)
                      return (
                        <tr key={choice.id} className="border-t border-hairline">
                          <td className="py-2 pr-3 text-ink">{item.name}</td>
                          <td className="py-2 pr-3 text-ink-muted">{choice.label}</td>
                          <td className="py-2 pr-3">{counts.booked}</td>
                          <td className="py-2 pr-3">{counts.receipt_submitted}</td>
                          <td className="py-2 pr-3">{counts.paid}</td>
                          <td className="py-2 pr-3">{counts.ready}</td>
                          <td className="py-2 pr-3">{counts.collected}</td>
                          <td className="py-2">{choice.stock == null ? 'No cap' : choice.stock}</td>
                        </tr>
                      )
                    }),
                  )}
                  {!items.length && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-ink-muted">
                        No items yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-ink-muted">
              Receipt files for orders closed more than 60 days ago can be deleted here. The order records stay.
            </p>
            <Button variant="ghost" size="sm" className="mt-2" loading={busy} onClick={purgeReceipts}>
              Purge old receipts
            </Button>
          </section>
        </>
      )}
    </div>
  )
}
