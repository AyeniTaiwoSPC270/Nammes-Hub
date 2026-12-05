import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import Breadcrumbs from '../../components/Breadcrumbs'
import { MERCH_TABS, normalizeMerchTab } from '../../lib/adminMerchTabs'
import AdminMerchItems from './AdminMerchItems'
import DeleteAllMerch from '../../components/admin/DeleteAllMerch'

// Orders is the heavier screen (every order, filters, counters) and most visits land on Items to set
// a drop up, so only Orders is split out. Same shape as /admin/calendar.
const AdminMerchOrders = lazy(() => import('./AdminMerchOrders'))

const BODIES = {
  items: AdminMerchItems,
  orders: AdminMerchOrders,
}

export default function AdminMerch() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = normalizeMerchTab(searchParams.get('tab'))
  const Body = BODIES[tab]
  const current = MERCH_TABS.find((entry) => entry.id === tab)

  // replace: a tab is a view of this page, so Back should leave the merch screen rather than walk
  // through every tab the admin looked at.
  const selectTab = (id) => {
    const next = { tab: id }
    // A status filter from the bell only belongs to Orders. Carry nothing else across a tab switch.
    if (id === 'orders' && searchParams.get('status')) next.status = searchParams.get('status')
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-6">
      <Breadcrumbs items={[{ label: 'Admin', to: '/admin' }, { label: 'Merch' }]} />
      <h1 className="text-3xl font-bold text-ink-900">Merch</h1>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Merch sections">
        {MERCH_TABS.map((entry) => {
          const active = entry.id === tab
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`merch-tab-${entry.id}`}
              aria-selected={active}
              aria-controls="merch-tabpanel"
              onClick={() => selectTab(entry.id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                active ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline hover:text-ink-900'
              }`}
            >
              {entry.label}
            </button>
          )
        })}
      </div>

      <p className="mt-4 max-w-3xl text-ink-muted">{current.description}</p>

      <div id="merch-tabpanel" role="tabpanel" aria-labelledby={`merch-tab-${tab}`} className="mt-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-hairline bg-surface" />}>
          <Body />
        </Suspense>
      </div>

      {/* Both tabs lose their data to this, so it lives on the shell rather than in one of them. */}
      <DeleteAllMerch />
    </div>
  )
}
