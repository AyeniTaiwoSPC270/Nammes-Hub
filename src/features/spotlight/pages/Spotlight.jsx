import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PageBanner from '../../../components/PageBanner'
import Reveal from '../../../components/ui/Reveal'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import { SkeletonCard } from '../../../components/ui/Skeleton'
import { ContentFeed, StoryCard, staggerDelay } from '../../../components/content/ContentCards'
import StoryGate from '../../../components/stories/StoryGate'
import FollowButton from '../../../components/stories/FollowButton'
import { kindLabel } from '../../../components/stories/storyFormat'
import { usePublishedSpotlightsQuery } from '../../../data/spotlights'
import { usePageBanner } from '../../../data/pageBanners'
import { usePageLook } from '../../../data/contentLooks'
import { useDocumentMeta } from '../../../lib/useDocumentMeta'
import { SPOTLIGHT_KINDS, filterArchive, publishedYear } from '../../../../api/_lib/storyRules.js'

const SELECT = 'min-h-10 rounded-md border border-hairline bg-surface px-3 text-sm text-ink'
const unique = (values) => [...new Set(values.filter(Boolean))].sort().reverse()

function SpotlightList() {
  const banner = usePageBanner('spotlight')
  const { theme } = usePageLook('spotlight')
  const query = usePublishedSpotlightsQuery()
  const [filters, setFilters] = useState({ kind: '', year: '', level: '', query: '' })
  const rows = useMemo(() => query.data ?? [], [query.data])
  const shown = useMemo(() => filterArchive(rows, filters), [rows, filters])
  const set = (key) => (event) => setFilters((current) => ({ ...current, [key]: event.target.value }))

  useDocumentMeta({ title: 'Spotlight', description: 'People in the department doing wonderful things.', path: '/spotlight' })

  return (
    <>
      <PageBanner
        images={banner?.image_urls}
        title={banner?.title ?? 'Spotlight'}
        subtitle={banner?.subtitle ?? 'People in our family doing wonderful things.'}
      />
      <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <input type="search" value={filters.query} onChange={set('query')} placeholder="Search names" aria-label="Search spotlights" className={SELECT} />
            <select value={filters.kind} onChange={set('kind')} aria-label="Category" className={SELECT}>
              <option value="">Everyone</option>
              {SPOTLIGHT_KINDS.map((kind) => (
                <option key={kind.value} value={kind.value}>{kind.label}</option>
              ))}
            </select>
            <select value={filters.year} onChange={set('year')} aria-label="Year" className={SELECT}>
              <option value="">Any year</option>
              {unique(rows.map(publishedYear)).map((year) => <option key={year}>{year}</option>)}
            </select>
            <select value={filters.level} onChange={set('level')} aria-label="Level or class" className={SELECT}>
              <option value="">Any level or class</option>
              {unique(rows.map((row) => row.level_or_year)).map((level) => <option key={level}>{level}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <FollowButton channel="spotlight" />
            <Link to="/spotlight/nominate" className="rounded-md bg-green-900 px-4 py-2 text-sm font-bold text-white no-underline hover:opacity-90">
              Suggest someone
            </Link>
          </div>
        </div>

        {query.isError && !query.data ? (
          <ErrorState message="Couldn't load the spotlights right now." onRetry={query.refetch} />
        ) : query.isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <SkeletonCard key={i} imageVariant="cover" />)}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState icon="groups" title={rows.length ? 'Nothing matches those filters' : 'No spotlights yet'} />
        ) : (
          <ContentFeed theme={theme}>
            {shown.map((row, i) => (
              <Reveal key={row.id} delay={staggerDelay(theme, i)}>
                <StoryCard
                  to={`/spotlight/${row.slug}`}
                  theme={theme}
                  image={row.photo_url}
                  eyebrow={[kindLabel(row.kind), row.level_or_year].filter(Boolean).join(' · ')}
                  title={row.name}
                  excerpt={row.headline}
                />
              </Reveal>
            ))}
          </ContentFeed>
        )}
      </div>
    </>
  )
}

export default function Spotlight() {
  return (
    <StoryGate flag="spotlight" title="Spotlight">
      <SpotlightList />
    </StoryGate>
  )
}
