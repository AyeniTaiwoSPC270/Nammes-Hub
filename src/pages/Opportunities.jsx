import { Link } from 'react-router-dom'
import PageBanner from '../components/PageBanner'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import Reveal from '../components/ui/Reveal'
import { SkeletonCard } from '../components/ui/Skeleton'
import { useOpportunitiesQuery, getOpenOpportunities, opportunityPath } from '../data/opportunities'
import { usePageBanner } from '../data/pageBanners'
import { deadlineLine, remainingLabel, todayKey } from '../../api/_lib/opportunityDeadline.js'
import { useDocumentMeta } from '../lib/useDocumentMeta'

// Eligibility is authored in a textarea, so its line breaks belong to the listing page. On a card a
// line break would push the title and the deadline out of line, so the preview is flattened.
function oneLine(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
}

function OpportunityCard({ item, today }) {
  const eligibility = oneLine(item.eligibility)

  // `h-full` fills the `Reveal` wrapper, which is the grid item and so already the row's height;
  // without it a listing with one line of eligibility ends higher than its neighbour.
  return (
    <Link
      to={opportunityPath(item.id)}
      className="group flex h-full flex-col overflow-hidden rounded-lg border border-hairline bg-surface text-inherit no-underline shadow-md transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="aspect-[16/9] w-full overflow-hidden bg-green-900">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center" aria-hidden="true">
            <span className="material-symbols-outlined text-5xl text-white/50">work</span>
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-xs font-bold uppercase tracking-[.05em] text-brand-orange">{item.type}</span>
          {remainingLabel(item.deadline, today) === 'Closes today' && (
            <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-600 dark:bg-brand-orange/15">
              Closes today
            </span>
          )}
        </div>
        <h3 className="line-clamp-2 text-lg font-bold text-ink-900 group-hover:underline">{item.title}</h3>
        <div className="text-sm text-ink-muted">{item.org}</div>
        {eligibility && (
          <p className="line-clamp-2 text-sm text-ink-muted">
            <span className="font-semibold text-ink-900">Who can apply: </span>
            {eligibility}
          </p>
        )}
        <div className="mt-auto pt-2 text-sm font-semibold text-orange-600">
          <time dateTime={item.deadline}>{deadlineLine(item.deadline, today)}</time>
        </div>
      </div>
    </Link>
  )
}

export default function Opportunities() {
  useDocumentMeta({ page: 'opportunities' })
  const { data, isLoading, isError, refetch } = useOpportunitiesQuery()
  const banner = usePageBanner('opportunities')

  const today = todayKey()
  const items = getOpenOpportunities(data ?? [], today)

  return (
    <div>
      <PageBanner
        images={banner?.image_urls}
        transition={banner?.transition}
        intervalSeconds={banner?.interval_seconds}
        title={banner?.title ?? 'Opportunities'}
        subtitle={banner?.subtitle ?? 'Explore current engineering roles, internships, and research positions.'}
      />
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <h2 className="mb-2 text-2xl font-bold text-ink-900">Current listings</h2>
        <p className="mb-6 max-w-2xl text-ink-muted">
          Open applications only, sorted by soonest deadline first.
        </p>

        {isError && !data ? (
          <ErrorState message="Couldn't load opportunities right now." onRetry={refetch} />
        ) : isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard imageVariant="cover" />
            <SkeletonCard imageVariant="cover" />
            <SkeletonCard imageVariant="cover" />
          </div>
        ) : items.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, i) => (
              <Reveal key={item.id} delay={Math.min(i * 0.04, 0.24)}>
                <OpportunityCard item={item} today={today} />
              </Reveal>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="work_off"
            title="No open opportunities"
            description="Internships, research roles, and job postings appear here while they are open for applications."
          />
        )}

        {items.length > 0 && (
          <p className="mt-8 text-sm text-ink-muted">
            Closed listings leave this page. A link you already have still shows the opportunity and
            its deadline.
          </p>
        )}
      </div>
    </div>
  )
}
