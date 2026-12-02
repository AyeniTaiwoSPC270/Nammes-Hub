import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import { useToast } from '../lib/ToastContext'
import {
  useMerchCancelMutation,
  useMerchFlag,
  useMerchOrderQuery,
  useMerchReceiptMutation,
} from '../data/merch'
import { formatNaira } from '../../api/_lib/merchRules'
import { canStudentCancel, formatMerchDate, statusMeta, studentNextStep } from '../lib/merchStatus'
import MerchStatusBadge from '../components/merch/MerchStatusBadge'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'

const TIMELINE = ['booked', 'receipt_submitted', 'paid', 'ready', 'collected']

function Timeline({ status }) {
  const current = TIMELINE.indexOf(status)
  return (
    <ol className="flex flex-col gap-0">
      {TIMELINE.map((step, index) => {
        const meta = statusMeta(step)
        const done = current > index
        const active = current === index
        return (
          <li key={step} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${
                  done
                    ? 'border-success bg-success text-white'
                    : active
                      ? 'border-brand bg-brand text-white'
                      : 'border-hairline bg-surface text-ink-muted'
                }`}
              >
                {done ? '✓' : index + 1}
              </span>
              {index < TIMELINE.length - 1 && <span className={`h-8 w-px ${done ? 'bg-success' : 'bg-hairline'}`} />}
            </div>
            <div className="pb-5">
              <p className={`text-sm font-semibold ${active ? 'text-ink-900' : 'text-ink-muted'}`}>{meta.label}</p>
              <p className="text-xs text-ink-muted">{meta.description}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export default function MerchOrder() {
  const { code } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const toast = useToast()
  const enabled = useMerchFlag()
  const orderQuery = useMerchOrderQuery(code)
  const receiptMutation = useMerchReceiptMutation()
  const cancelMutation = useMerchCancelMutation()

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState icon="storefront" title="Merch is switched off" description="The store is not open right now." />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="shopping_bag"
          title="Sign in to see this order"
          description="An order page is private to the account that booked it."
        />
        <div className="mt-6 flex justify-center">
          <Link
            to="/login"
            state={{ from: { pathname: location.pathname } }}
            className="font-semibold text-brand hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    )
  }

  if (orderQuery.isPending) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
        <SkeletonCard />
      </div>
    )
  }

  if (orderQuery.isError) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
        <ErrorState message="That order could not be loaded. Check the code and try again." onRetry={() => orderQuery.refetch()} />
      </div>
    )
  }

  const data = orderQuery.data
  if (!data) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="search_off"
          title="Order not found"
          description="No order with that code belongs to your account. Check the code on your receipt, or open My orders."
        />
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/merch/orders" className="font-semibold text-brand hover:underline">
            My orders
          </Link>
          <Link to="/merch" className="font-semibold text-ink-muted hover:underline">
            Browse merch
          </Link>
        </div>
      </div>
    )
  }

  const { order, item } = data
  const meta = statusMeta(order.status)
  const closed = ['cancelled', 'expired', 'collected'].includes(order.status)
  const canUpload = order.status === 'booked' || order.status === 'receipt_submitted'
  const instructions = item?.payment_instructions?.trim()
  const pickupNote = item?.pickup_note?.trim()

  const upload = (event) => {
    const file = event.target.files?.[0]
    // Reset first: choosing the same file again after a refused upload must still fire onChange.
    event.target.value = ''
    if (!file) return
    receiptMutation.mutate(
      { order, userId: user.id, file },
      {
        onSuccess: () => toast.success('Receipt uploaded. An admin will confirm the payment.'),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  const cancel = () => {
    if (!window.confirm('Cancel this order? The stock will be released. This cannot be undone.')) return
    cancelMutation.mutate(
      { orderId: order.id },
      {
        onSuccess: () => toast.success('Order cancelled.'),
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
      <Link
        to="/merch/orders"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-brand"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          arrow_back
        </span>
        My orders
      </Link>

      <header className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-brand-orange">Order</p>
          <h1 className="mt-1 font-mono text-3xl font-bold text-ink-900">{order.order_code}</h1>
        </div>
        <MerchStatusBadge status={order.status} className="mt-1" />
      </header>

      <p className="mt-3 text-ink-muted">{studentNextStep(order)}</p>

      {(order.status === 'cancelled' || order.status === 'expired') && (
        <div className="mt-5 rounded-md border border-danger/30 bg-danger-bg p-4 text-sm text-danger">
          {order.status === 'cancelled'
            ? order.cancel_reason || 'This order was cancelled. Any stock held for it has been released.'
            : 'This order expired because it was not paid before the deadline. The stock has been released.'}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <h2 className="text-sm font-bold text-ink-900">What you booked</h2>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div>
                <p className="font-bold text-ink-900">{order.item_name}</p>
                {order.variant_label && <p className="text-sm text-ink-muted">{order.variant_label}</p>}
                <p className="text-sm text-ink-muted">
                  {order.quantity} × {formatNaira(order.unit_price_ngn)}
                </p>
              </div>
              <p className="font-mono text-xl font-bold text-brand-orange">{formatNaira(order.total_ngn)}</p>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-hairline pt-4 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Booked</dt>
                <dd className="mt-0.5 text-ink">{formatMerchDate(order.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
                  {order.status === 'booked' ? 'Pay before' : 'Payment window'}
                </dt>
                <dd className="mt-0.5 text-ink">
                  {order.status === 'booked' ? formatMerchDate(order.expires_at) : 'Closed'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Name</dt>
                <dd className="mt-0.5 text-ink">{order.full_name}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Phone</dt>
                <dd className="mt-0.5 text-ink">{order.phone}</dd>
              </div>
            </dl>
          </section>

          {(order.status === 'booked' || order.status === 'receipt_submitted' || (order.status === 'paid' && pickupNote)) && (
            <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
              <h2 className="text-sm font-bold text-ink-900">
                {order.status === 'paid' ? 'Pickup' : 'How to pay'}
              </h2>
              {order.status === 'paid' ? (
                <p className="mt-2 whitespace-pre-line text-sm text-ink-muted">
                  {pickupNote || 'The pickup place and date will appear here when the merch is ready.'}
                </p>
              ) : (
                <>
                  <div className="mt-3 rounded-md bg-surface-low p-4">
                    <p className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
                      Transfer narration
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-ink-900">{order.order_code}</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Put this code in the narration so the payment can be matched to your order.
                    </p>
                  </div>
                  {instructions ? (
                    <p className="mt-3 whitespace-pre-line text-sm text-ink">{instructions}</p>
                  ) : (
                    <p className="mt-3 text-sm text-ink-muted">
                      The admin has not written the account details yet. Contact an exco before paying.
                    </p>
                  )}
                  <p className="mt-3 text-sm font-semibold text-ink">
                    Amount: {formatNaira(order.total_ngn)}
                  </p>
                </>
              )}
            </section>
          )}

          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <h2 className="text-sm font-bold text-ink-900">Receipt</h2>
            {order.reject_reason && order.status === 'booked' && (
              <div className="mt-3 rounded-md border border-danger/30 bg-danger-bg p-3 text-sm text-danger">
                <p className="font-semibold">The last receipt was not accepted</p>
                <p className="mt-1">{order.reject_reason}</p>
              </div>
            )}
            {order.receipt_path ? (
              <p className="mt-3 text-sm text-ink-muted">
                A receipt was uploaded
                {order.receipt_submitted_at ? ` on ${formatMerchDate(order.receipt_submitted_at, true)}` : ''}. Only a
                merch admin can open it.
              </p>
            ) : (
              <p className="mt-3 text-sm text-ink-muted">No receipt uploaded yet.</p>
            )}

            {canUpload && (
              <div className="mt-4">
                <label
                  className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border px-5 py-2 text-sm font-bold transition-colors ${
                    receiptMutation.isPending
                      ? 'cursor-wait border-hairline bg-surface-low text-ink-muted'
                      : 'border-brand bg-brand text-white hover:opacity-90'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    upload_file
                  </span>
                  {receiptMutation.isPending ? 'Uploading…' : order.receipt_path ? 'Replace receipt' : 'Upload receipt'}
                  <input
                    type="file"
                    className="hidden"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={receiptMutation.isPending}
                    onChange={upload}
                  />
                </label>
                <p className="mt-2 text-xs text-ink-muted">JPEG, PNG, WebP or PDF, up to 5 MB.</p>
              </div>
            )}
          </section>

          {canStudentCancel(order.status) && (
            <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
              <h2 className="text-sm font-bold text-ink-900">Cancel this order</h2>
              <p className="mt-2 text-sm text-ink-muted">
                You can cancel before payment. After an admin confirms it, only an admin can cancel and any refund is
                handled outside the Hub.
              </p>
              <Button variant="destructive" size="sm" className="mt-3" loading={cancelMutation.isPending} onClick={cancel}>
                Cancel order
              </Button>
            </section>
          )}

          {closed && order.status === 'collected' && (
            <p className="text-sm text-ink-muted">Collected on {formatMerchDate(order.collected_at)}. Thank you.</p>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <h2 className="text-sm font-bold text-ink-900">Progress</h2>
            <div className="mt-4">
              <Timeline status={order.status} />
            </div>
            <p className="mt-2 text-xs text-ink-muted">{meta.description}</p>
          </section>

          {pickupNote && order.status !== 'paid' && (
            <section className="rounded-lg border border-hairline bg-surface-low p-5">
              <h2 className="text-sm font-bold text-ink-900">Pickup</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-ink-muted">{pickupNote}</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
