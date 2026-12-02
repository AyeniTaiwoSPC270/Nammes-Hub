import { Link } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import { useMerchFlag, useMyMerchOrdersQuery } from '../data/merch'
import { formatNaira } from '../../api/_lib/merchRules'
import { formatMerchDate, statusMeta } from '../lib/merchStatus'
import MerchStatusBadge from '../components/merch/MerchStatusBadge'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'

export default function MerchOrders() {
  const { user } = useAuth()
  const enabled = useMerchFlag()
  const ordersQuery = useMyMerchOrdersQuery(user?.id)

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
          title="Sign in to see your orders"
          description="Your merch orders are tied to your Hub account."
        />
        <div className="mt-6 flex justify-center gap-3">
          {/* Login reads location.state.from, not a query param; a `?from=` link would land on Home. */}
          <Link
            to="/login"
            state={{ from: { pathname: '/merch/orders' } }}
            className="font-semibold text-brand hover:underline"
          >
            Sign in
          </Link>
          <Link to="/merch" className="font-semibold text-ink-muted hover:underline">
            Browse merch
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-brand-orange">NAMMES merch</p>
          <h1 className="mt-2 text-3xl font-bold text-ink-900">My orders</h1>
        </div>
        <Link to="/merch" className="text-sm font-semibold text-brand hover:underline">
          Browse merch
        </Link>
      </div>

      <div className="mt-8">
        {ordersQuery.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : ordersQuery.isError ? (
          <ErrorState message="Your orders could not be loaded." onRetry={() => ordersQuery.refetch()} />
        ) : ordersQuery.data?.length ? (
          <div className="flex flex-col gap-4">
            {ordersQuery.data.map((order) => (
              <Link
                key={order.id}
                to={`/merch/orders/${order.order_code}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-hairline bg-surface p-5 no-underline shadow-md transition-colors hover:border-brand"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink-900">{order.order_code}</span>
                    <MerchStatusBadge status={order.status} />
                  </div>
                  <p className="mt-2 font-bold text-ink-900">
                    {order.item_name}
                    {order.variant_label ? ` — ${order.variant_label}` : ''}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {order.quantity} × {formatNaira(order.unit_price_ngn)} · Booked {formatMerchDate(order.created_at)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-brand-orange">{formatNaira(order.total_ngn)}</p>
                  <p className="text-xs text-ink-muted">
                    {order.status === 'booked'
                      ? `Pay before ${formatMerchDate(order.expires_at)}`
                      : statusMeta(order.status).label}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="shopping_bag"
            title="No orders yet"
            description="Book something from the merch page and it will appear here."
          />
        )}
      </div>
    </div>
  )
}
