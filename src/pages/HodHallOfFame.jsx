import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import HodNav from '../components/hod/HodNav'
import { Eyebrow, SectionHeading } from '../components/hod/HodPrimitives'
import { useHodBundleQuery, useHodEditionsQuery, useHodFlag } from '../data/hod'
import { hallSummary, ordinal } from '../lib/hodHall'
import { formatEditionDates } from '../lib/hodTime'

/**
 * Previous editions. An edition is already a row, so this page is a read: the champion is the top of the
 * overall table, and each sport's winner comes from the same `applyResults` the sport pages use. Nothing is
 * snapshotted at the end of an edition, so correcting an old score corrects the hall too.
 */
function EditionBody({ edition }) {
  const query = useHodBundleQuery(edition.id)

  if (query.isLoading) return <SkeletonCard />

  if (query.isError) {
    return <ErrorState message="This edition could not be loaded." onRetry={query.refetch} />
  }

  const summary = hallSummary(query.data)

  if (!summary.decided) {
    return (
      <p className="rounded-lg border border-hairline bg-surface-low px-4 py-5 text-sm text-ink-muted">
        No result was recorded for this edition, so there is no champion to remember.
      </p>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section aria-labelledby={`overall-${edition.id}`}>
        <h3 id={`overall-${edition.id}`} className="mb-2 text-xs font-bold uppercase tracking-[.06em] text-ink-muted">
          Final overall table
        </h3>
        <ol className="overflow-hidden rounded-lg border border-hairline">
          {summary.podium.map((row) => (
            <li
              key={row.level}
              className="flex items-center justify-between gap-3 border-b border-hairline bg-surface px-4 py-2.5 last:border-0"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="w-8 font-mono text-xs font-bold text-ink-muted">{ordinal(row.position)}</span>
                <span className="truncate text-sm font-semibold text-ink-900">{row.level} Level</span>
              </span>
              <span className="flex items-baseline gap-2">
                <span className="font-display text-lg font-bold tabular-nums text-ink-900">{row.points}</span>
                <span className="text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">pts</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby={`sports-${edition.id}`}>
        <h3 id={`sports-${edition.id}`} className="mb-2 text-xs font-bold uppercase tracking-[.06em] text-ink-muted">
          Sport champions
        </h3>
        {summary.sportChampions.length === 0 ? (
          <p className="rounded-lg border border-hairline bg-surface-low px-4 py-5 text-sm text-ink-muted">
            No sport was decided.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {summary.sportChampions.map((row) => (
              <li
                key={row.sport.id}
                className="flex items-center gap-2.5 rounded-lg border border-hairline bg-surface px-3 py-2"
              >
                <span className="material-symbols-outlined text-lg text-brand-orange" aria-hidden="true">
                  {row.sport.icon || 'trophy'}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink-900">{row.label}</span>
                  <span className="block truncate text-xs text-ink-muted">{row.sport.name}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function EditionCard({ edition, current }) {
  const [open, setOpen] = useState(false)

  return (
    <li className="rounded-lg border border-hairline bg-surface">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate text-base font-bold text-ink-900">{edition.name}</span>
            {current && (
              <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[.04em] text-orange-600">
                In progress
              </span>
            )}
          </span>
          <span className="mt-0.5 block text-xs text-ink-muted">
            {formatEditionDates(edition.starts_on, edition.ends_on)}
            {edition.tagline ? ` · ${edition.tagline}` : ''}
          </span>
        </span>
        <span className="material-symbols-outlined text-xl text-ink-muted" aria-hidden="true">
          {open ? 'expand_less' : 'expand_more'}
        </span>
      </button>
      {open && (
        <div className="border-t border-hairline p-4">
          <EditionBody edition={edition} />
        </div>
      )}
    </li>
  )
}

export default function HodHallOfFame() {
  const enabled = useHodFlag()
  const query = useHodEditionsQuery()

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonCard />
        <div className="mt-4">
          <SkeletonCard />
        </div>
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The hall of fame could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  const editions = query.data ?? []
  const past = editions.filter((edition) => !edition.is_current)

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
      <HodNav className="mb-8" />
      <Eyebrow>HOD Games</Eyebrow>
      <SectionHeading
        title="Hall of fame"
        note="Every edition that has been played, and who took it. Open one to see the final table and each sport's winner."
      />

      {editions.length === 0 ? (
        <EmptyState
          icon="emoji_events"
          title="No editions yet"
          description="The first HOD Games edition will be remembered here once it has been set up."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {editions.map((edition) => (
            <EditionCard key={edition.id} edition={edition} current={edition.is_current} />
          ))}
        </ul>
      )}

      {editions.length > 0 && past.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">
          This is the first edition — its page will fill in as results are recorded.
        </p>
      )}
    </div>
  )
}
