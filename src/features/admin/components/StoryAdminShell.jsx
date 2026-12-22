import { Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import Breadcrumbs from '../../../components/Breadcrumbs'
import { normalizeStoryTab } from '../lib/adminStoryTabs'

/** Heading, tabs and the lazy body, shared by the two story admin screens. `render(tab)` returns the body. */
export default function StoryAdminShell({ title, tabs, render }) {
  const [params, setParams] = useSearchParams()
  const tab = normalizeStoryTab(tabs, params.get('tab'))
  const current = tabs.find((entry) => entry.id === tab)

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-6">
      <Breadcrumbs items={[{ label: 'Admin', to: '/admin' }, { label: title }]} />
      <h1 className="text-3xl font-bold text-ink-900">{title}</h1>
      <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label={`${title} sections`}>
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={entry.id === tab}
            onClick={() => setParams({ tab: entry.id }, { replace: true })}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              entry.id === tab ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline hover:text-ink-900'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <p className="mt-4 max-w-3xl text-ink-muted">{current.description}</p>
      <div role="tabpanel" className="mt-6">
        <Suspense fallback={<div className="h-64 animate-pulse rounded-lg border border-hairline bg-surface" />}>{render(tab)}</Suspense>
      </div>
    </div>
  )
}
