import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Breadcrumbs from '../../../components/Breadcrumbs'
import ErrorState from '../../../components/ui/ErrorState'
import Badge from '../../../components/ui/Badge'
import { HOD_TABS, normalizeHodTab } from '../../../lib/hodAdminTabs'
import { useHodBundleQuery, useHodEditionsQuery } from '../../../data/hod'

// Only Edition is eager: it is where a new tournament starts. The desk and the other four screens are
// loaded on demand, so an admin fixing a kick-off time does not pay for the phone scorer's bundle.
const HodEditionBody = lazy(() => import('./hod/HodEditionBody'))
const HodSportsBody = lazy(() => import('./hod/HodSportsBody'))
const HodSquadsBody = lazy(() => import('./hod/HodSquadsBody'))
const HodFixturesBody = lazy(() => import('./hod/HodFixturesBody'))
const HodDeskBody = lazy(() => import('./hod/HodDeskBody'))
const HodFansBody = lazy(() => import('./hod/HodFansBody'))
const HodSponsorsBody = lazy(() => import('./hod/HodSponsorsBody'))
const HodAwardsBody = lazy(() => import('./hod/HodAwardsBody'))

const BODIES = {
  edition: HodEditionBody,
  sports: HodSportsBody,
  squads: HodSquadsBody,
  fixtures: HodFixturesBody,
  desk: HodDeskBody,
  fans: HodFansBody,
  sponsors: HodSponsorsBody,
  awards: HodAwardsBody,
}

export default function AdminHodGames() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = normalizeHodTab(searchParams.get('tab'))
  const Body = BODIES[tab]
  const currentTab = HOD_TABS.find((entry) => entry.id === tab)

  const editionsQuery = useHodEditionsQuery()
  const editions = useMemo(() => editionsQuery.data ?? [], [editionsQuery.data])
  const [editionId, setEditionId] = useState(null)
  const bundleQuery = useHodBundleQuery(editionId)

  // Land on the current edition, or the newest one. The effect also recovers when the selected
  // edition is deleted: an id that is no longer in the list is replaced rather than left selected
  // with an empty body.
  useEffect(() => {
    if (editionId && editions.some((edition) => edition.id === editionId)) return
    const current = editions.find((edition) => edition.is_current) ?? editions[0]
    setEditionId(current?.id ?? null)
  }, [editions, editionId])

  // replace, not push: a tab is a view of one page, so Back should leave the page, not walk the tabs.
  const selectTab = (id) => setSearchParams({ tab: id }, { replace: true })

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-6">
      <Breadcrumbs items={[{ label: 'Admin', to: '/admin' }, { label: 'HOD Games' }]} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold text-ink-900">HOD Games</h1>
        {editions.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Edition</span>
            <select
              value={editionId ?? ''}
              onChange={(event) => setEditionId(event.target.value || null)}
              className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
            >
              {editions.map((edition) => (
                <option key={edition.id} value={edition.id}>
                  {edition.name}
                </option>
              ))}
            </select>
            {editions.find((edition) => edition.id === editionId)?.is_current && <Badge tone="updated">Current</Badge>}
          </label>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="HOD Games sections">
        {HOD_TABS.map((entry) => {
          const active = entry.id === tab
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`hod-tab-${entry.id}`}
              aria-selected={active}
              aria-controls="hod-tabpanel"
              onClick={() => selectTab(entry.id)}
              className={`min-h-10 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                active ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline hover:text-ink-900'
              }`}
            >
              {entry.label}
            </button>
          )
        })}
      </div>

      <p className="mt-4 max-w-3xl text-ink-muted">{currentTab.description}</p>

      <div id="hod-tabpanel" role="tabpanel" aria-labelledby={`hod-tab-${tab}`} className="mt-6">
        {editionsQuery.isError ? (
          <ErrorState message="Editions could not be loaded." onRetry={editionsQuery.refetch} />
        ) : bundleQuery.isError ? (
          <ErrorState message="This edition could not be loaded." onRetry={bundleQuery.refetch} />
        ) : (
          <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-hairline bg-surface" />}>
            <Body
              bundle={bundleQuery.data ?? null}
              editions={editions}
              editionId={editionId}
              onSelectEdition={setEditionId}
            />
          </Suspense>
        )}
      </div>
    </div>
  )
}
