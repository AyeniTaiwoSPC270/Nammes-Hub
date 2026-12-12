import { Link, Navigate } from 'react-router-dom'
import PageBanner from '../components/PageBanner'
import { usePageBanner } from '../data/pageBanners'
import { useMerchFlag, useMerchItemsQuery, merchImageUrl } from '../data/merch'
import { formatNaira } from '../../api/_lib/merchRules'
import { merchAvailability } from '../lib/merchStatus'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import { useDocumentMeta } from '../lib/useDocumentMeta'

function ItemCard({ item }) {
  const availability = merchAvailability(item)
  const image = merchImageUrl(item.image_paths?.[0])

  return (
    <Link
      to={`/merch/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-lg border border-hairline bg-surface no-underline shadow-md transition-transform duration-150 hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-low">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-ink-muted">
            <span className="material-symbols-outlined text-5xl" aria-hidden="true">
              storefront
            </span>
          </span>
        )}
        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-semibold ${
            availability.soldOut ? 'bg-danger text-white' : 'bg-surface text-ink-900'
          }`}
        >
          {availability.label}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-ink-900">{item.name}</h2>
          <span className="shrink-0 font-mono text-sm font-bold text-brand-orange">{formatNaira(item.price_ngn)}</span>
        </div>
        {item.description && <p className="line-clamp-2 text-sm text-ink-muted">{item.description}</p>}
        {item.pickup_note && (
          <p className="mt-auto flex items-start gap-1.5 text-xs text-ink-muted">
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              storefront
            </span>
            <span className="line-clamp-2">{item.pickup_note}</span>
          </p>
        )}
      </div>
    </Link>
  )
}

export default function Merch() {
  useDocumentMeta({ page: 'merch' })
  const enabled = useMerchFlag()
  const itemsQuery = useMerchItemsQuery(enabled)
  const banner = usePageBanner('merch')

  // The kill switch takes the page with it, not just the nav link: a bookmarked URL must not land on
  // a half-built store after the exco has switched merch off.
  if (!enabled) return <Navigate to="/" replace />

  return (
    <div>
      <PageBanner
        images={banner?.image_urls}
        transition={banner?.transition}
        intervalSeconds={banner?.interval_seconds}
        title={banner?.title ?? 'Department merch'}
        subtitle={
          banner?.subtitle ??
          'Book an item here, pay by bank transfer to the NAMMES account, and upload your receipt. Your order is confirmed once an admin checks the payment. Pickup only.'
        }
      />

      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        {itemsQuery.isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonCard key={index} imageVariant="cover" />
            ))}
          </div>
        ) : itemsQuery.isError ? (
          <ErrorState message="The merch items could not be loaded." onRetry={() => itemsQuery.refetch()} />
        ) : itemsQuery.data?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {itemsQuery.data.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="storefront"
            title="No merch on sale right now"
            description="The next drop will appear here when an admin makes it live."
          />
        )}

        <p className="mt-8 text-sm text-ink-muted">
          Already booked?{' '}
          <Link to="/merch/orders" className="font-semibold text-brand hover:underline">
            See your orders
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
