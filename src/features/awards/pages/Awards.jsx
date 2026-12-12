import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../../lib/AuthContext'
import { useToast } from '../../../lib/ToastContext'
import { useOwnProfileQuery } from '../../../data/profiles'
import { useLatestSeasonQuery } from '../../../data/awardSeasons'
import { useMyNominationsQuery, upsertNomination } from '../../../data/awardNominations'
import { useNomineesQuery } from '../../../data/awardNominees'
import { useMyVotesQuery, useSeasonTallyQuery, useBallotCountQuery, submitBallot } from '../../../data/awardVotes'
import { trackFunnel } from '../../../lib/funnelTracker'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import PageBanner from '../../../components/PageBanner'
import Reveal from '../../../components/ui/Reveal'
import NominationCategoryField from '../components/NominationCategoryField'
import NomineeOption from '../components/NomineeOption'
import ResultsSummary from '../components/ResultsSummary'
import { usePageBanner } from '../../../data/pageBanners'
import { useDocumentMeta } from '../../../lib/useDocumentMeta'
import { shareOrDownloadCard } from '../../../lib/shareCard'

const CARD_STAGGER = 0.06
const MAX_STAGGER_DELAY = 0.3

// One shape for every phase's wait: the banner is already painted above, so only the body needs to
// hold the space. A null here collapses the page and shows the footer first.
function AwardsLoadingSkeleton() {
  return (
    <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6" aria-busy="true" aria-label="Loading awards">
      <div className="h-8 w-2/3 animate-pulse rounded-sm bg-hairline" />
      <div className="mt-3 h-4 w-full animate-pulse rounded-sm bg-hairline" />
      <div className="mt-5 h-24 animate-pulse rounded-lg bg-surface-low" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="mt-6 rounded-lg border border-hairline bg-surface p-5 shadow-sm">
          <div className="h-4 w-1/3 animate-pulse rounded-sm bg-hairline" />
          <div className="mt-3 h-16 animate-pulse rounded-md bg-hairline" />
        </div>
      ))}
    </div>
  )
}

// The banner is owned by the wrapper below so that every phase keeps its own early return.
// Season state stays the subheading: the banner says what the page is, the heading says which season.
function AwardsBody() {
  const { user, loading: authLoading } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()
  const profileQuery = useOwnProfileQuery(user?.id)
  const seasonQuery = useLatestSeasonQuery()
  const season = seasonQuery.data
  const nominationsQuery = useMyNominationsQuery(season?.id, user?.id)

  const [drafts, setDrafts] = useState({})
  const [photoDrafts, setPhotoDrafts] = useState({})
  const [selections, setSelections] = useState({})
  const categoryIds = season?.categories.map((c) => c.id) ?? []
  const nomineesQuery = useNomineesQuery(categoryIds)
  const myVotesQuery = useMyVotesQuery(season?.id, user?.id)
  const revealedSeasonId = season?.phase === 'revealed' ? season.id : undefined
  const seasonTallyQuery = useSeasonTallyQuery(revealedSeasonId)
  const ballotCountQuery = useBallotCountQuery(revealedSeasonId)

  useEffect(() => {
    if (!nominationsQuery.data) return
    const nextNames = {}
    const nextPhotos = {}
    nominationsQuery.data.forEach((n) => {
      nextNames[n.category_id] = n.nominee_name
      nextPhotos[n.category_id] = n.photo_url || ''
    })
    setDrafts(nextNames)
    setPhotoDrafts(nextPhotos)
  }, [nominationsQuery.data])

  const nominationsByCategory = {}
  ;(nominationsQuery.data || []).forEach((n) => {
    nominationsByCategory[n.category_id] = n
  })

  const submitMutation = useMutation({
    mutationFn: async () => {
      const jobs = season.categories
        .filter((c) => (drafts[c.id] || '').trim() && photoDrafts[c.id])
        .map((c) => {
          const existing = nominationsByCategory[c.id]
          return upsertNomination({
            id: existing?.id,
            categoryId: c.id,
            userId: user.id,
            nomineeName: drafts[c.id].trim(),
            photoUrl: photoDrafts[c.id],
          })
        })
      await Promise.all(jobs)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['award_nominations', 'mine', season.id, user.id] })
      toast.success('Nominations saved — thank you!')
    },
    onError: (error) => toast.error(error.message),
  })

  async function handleShareNominee(nominee) {
    try {
      await shareOrDownloadCard(
        `/api/award-card?type=campaign&nomineeId=${nominee.id}`,
        `${nominee.name.replace(/\s+/g, '-')}-campaign-card.png`,
        `Vote for ${nominee.name}`,
      )
    } catch (error) {
      toast.error(error.message)
    }
  }

  const voteMutation = useMutation({
    mutationFn: async () => {
      const choices = Object.entries(selections).map(([category_id, nominee_id]) => ({ category_id, nominee_id }))
      await submitBallot(choices)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['award_votes', 'mine', season.id, user.id] })
      trackFunnel('award_vote')
      toast.success('Your vote has been recorded — thank you!')
    },
    onError: (error) => toast.error(error.message),
  })

  if (seasonQuery.isError) {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <ErrorState message="Couldn't load the awards page." onRetry={seasonQuery.refetch} />
      </div>
    )
  }
  if (seasonQuery.isLoading || authLoading) return <AwardsLoadingSkeleton />

  if (!season) {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <EmptyState icon="how_to_vote" title="No award season yet" description="Check back once an award season is announced." />
      </div>
    )
  }

  if (season.phase === 'revealed') {
    if (!nomineesQuery.data || !seasonTallyQuery.data || ballotCountQuery.data === undefined) {
      return <AwardsLoadingSkeleton />
    }
    const nomineesByCategory = {}
    categoryIds.forEach((id) => {
      nomineesByCategory[id] = nomineesQuery.data.filter((n) => n.category_id === id)
    })
    const ballotCount = ballotCountQuery.data

    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
        <Reveal>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-100 text-orange-600">
              <span className="material-symbols-outlined text-3xl">trophy</span>
            </span>
            <span className="inline-flex items-center rounded-full bg-green-900 px-3 py-1 text-xs font-semibold uppercase tracking-[.05em] text-white">
              Results revealed
            </span>
            <h2 className="text-2xl font-bold text-ink-900">{season.title} — Results</h2>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 rounded-lg bg-surface-low p-4 shadow-sm sm:grid-cols-2">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-surface text-brand shadow-sm">
                <span className="material-symbols-outlined text-xl">how_to_vote</span>
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Ballots cast</span>
                <span className="text-lg font-bold text-ink-900">{ballotCount}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-surface text-brand shadow-sm">
                <span className="material-symbols-outlined text-xl">workspace_premium</span>
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Categories</span>
                <span className="text-lg font-bold text-ink-900">{season.categories.length}</span>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.06} className="mt-6">
          <ResultsSummary categories={season.categories} nomineesByCategory={nomineesByCategory} tallyRows={seasonTallyQuery.data} />
        </Reveal>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <Reveal>
          <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
          <p className="mt-4 text-ink-muted">Sign in with your department account to take part.</p>
          <Link to="/login" state={{ from: { pathname: '/awards' } }}>
            <Button variant="primary" className="mt-4">Sign in</Button>
          </Link>
        </Reveal>
      </div>
    )
  }

  if (!profileQuery.isLoading && !profileQuery.data) {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <Reveal>
          <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
          <p className="mt-4 text-ink-muted">
            Your account doesn&rsquo;t have a matric number on file, so it can&rsquo;t take part in this award. Contact
            an exco member to get this fixed.
          </p>
        </Reveal>
      </div>
    )
  }

  if (season.phase === 'nominating') {
    const answeredCount = season.categories.filter((c) => (drafts[c.id] || '').trim() && photoDrafts[c.id]).length
    const totalCategories = season.categories.length
    const pct = totalCategories ? Math.round((answeredCount / totalCategories) * 100) : 0

    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <Reveal>
          {/* The breadcrumb that used to sit here repeated the banner's own title, and an admin who
              retitles the banner would leave it contradicting itself. */}
          <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
          <p className="mt-2 text-ink-muted">Nominate someone for each category. You can change your nominee until nominations close.</p>

          <div className="mt-5 rounded-lg bg-surface-low p-4 shadow-sm">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-brand">
                <span className="material-symbols-outlined text-lg">task_alt</span>
                Submission progress
              </span>
              <span className="font-semibold text-ink-900">
                {answeredCount} of {totalCategories} categories nominated
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-hairline/60">
              <div className="h-full rounded-full bg-green-900 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </Reveal>

        <div className="mt-6 flex flex-col gap-4">
          {season.categories.map((c, i) => (
            <Reveal key={c.id} delay={Math.min(i * CARD_STAGGER, MAX_STAGGER_DELAY)}>
              <NominationCategoryField
                category={c}
                index={i}
                value={drafts[c.id]}
                onChange={(value) => setDrafts((prev) => ({ ...prev, [c.id]: value }))}
                photoUrl={photoDrafts[c.id]}
                onPhotoChange={(url) => setPhotoDrafts((prev) => ({ ...prev, [c.id]: url }))}
              />
            </Reveal>
          ))}
        </div>

        <Button variant="primary" className="mt-6 w-full sm:w-auto" onClick={() => submitMutation.mutate()} loading={submitMutation.isPending}>
          <span className="material-symbols-outlined text-lg">save</span>
          Save nominations
        </Button>
      </div>
    )
  }

  if (season.phase === 'curating') {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
        <EmptyState icon="hourglass_top" title="Nominations closed" description="The shortlist is being finalized — voting opens soon." />
      </div>
    )
  }

  if (season.phase === 'closed') {
    return (
      <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
        <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
        <EmptyState icon="how_to_vote" title="Voting closed" description="Results will be announced soon." />
      </div>
    )
  }

  if (season.phase === 'voting') {
    if (!nomineesQuery.data || !myVotesQuery.data) return <AwardsLoadingSkeleton />

    if (myVotesQuery.data.length > 0) {
      return (
        <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6">
          <h2 className="text-2xl font-bold text-ink-900">{season.title}</h2>
          <EmptyState icon="check_circle" title="You've already voted" description="Thanks for taking part — results will be announced soon." />
        </div>
      )
    }

    const votableCategories = season.categories.filter(
      (c) => nomineesQuery.data.filter((n) => n.category_id === c.id).length > 0,
    )
    const answeredCount = votableCategories.filter((c) => selections[c.id]).length
    const allAnswered = answeredCount === votableCategories.length
    const pct = votableCategories.length ? Math.round((answeredCount / votableCategories.length) * 100) : 0

    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 pb-28 sm:px-6">
        <Reveal>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-[.05em] text-orange-600">
            <span className="material-symbols-outlined text-base">how_to_vote</span>
            Annual departmental poll
          </span>
          <h2 className="mt-2 text-2xl font-bold text-ink-900">{season.title}</h2>
          <p className="mt-2 text-ink-muted">Pick one nominee per category, then submit your whole ballot.</p>

          <div className="mt-5 flex flex-col gap-3 rounded-lg bg-surface-low p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-900 text-white">
                <span className="material-symbols-outlined text-xl">verified_user</span>
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand">Official student ballot</span>
                <span className="text-sm text-ink-muted">
                  Matric no: <strong className="text-ink-900">{profileQuery.data?.student_id ?? '—'}</strong> verified &middot; 1 vote per
                  student
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-900 shadow-sm sm:self-center">
              <span className="h-2 w-2 animate-pulse rounded-full bg-orange-500" />
              Polling live
            </span>
          </div>

          <div className="mt-4 rounded-lg bg-surface-low p-4 shadow-sm">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-brand">
                <span className="material-symbols-outlined text-lg">fact_check</span>
                Categories completed: <span className="text-ink-900">{answeredCount} of {votableCategories.length}</span>
              </span>
              <span className="text-xs font-semibold text-orange-600">{pct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-hairline/60">
              <div className="h-full rounded-full bg-green-900 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {votableCategories.map((c) => (
                <span key={c.id} className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <span className={['h-2 w-2 rounded-full', selections[c.id] ? 'bg-green-900' : 'bg-hairline'].join(' ')} />
                  {c.title}
                </span>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-6 flex flex-col gap-6">
          {votableCategories.map((c, i) => (
            <Reveal key={c.id} delay={Math.min(i * CARD_STAGGER, MAX_STAGGER_DELAY)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-900 text-xs font-bold text-white">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="text-lg font-bold text-ink-900">{c.title}</h3>
                </div>
                <span
                  className={[
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                    selections[c.id] ? 'bg-green-900/10 text-brand' : 'text-ink-muted',
                  ].join(' ')}
                >
                  <span className="material-symbols-outlined text-base">{selections[c.id] ? 'check' : 'radio_button_unchecked'}</span>
                  {selections[c.id] ? 'Pick recorded' : 'Select a nominee'}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {nomineesQuery.data
                  .filter((n) => n.category_id === c.id)
                  .map((n) => (
                    <NomineeOption
                      key={n.id}
                      nominee={n}
                      selected={selections[c.id] === n.id}
                      onSelect={() => setSelections((prev) => ({ ...prev, [c.id]: n.id }))}
                      onShare={() => handleShareNominee(n)}
                    />
                  ))}
              </div>
            </Reveal>
          ))}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-6">
          <div className="mx-auto flex max-w-[900px] flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-low text-brand">
                <span className="material-symbols-outlined text-xl">{allAnswered ? 'verified' : 'pending_actions'}</span>
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-ink-900">{allAnswered ? 'Ballot ready to submit' : 'Incomplete ballot'}</span>
                <span className="text-xs text-ink-muted">
                  {allAnswered
                    ? 'All categories completed.'
                    : `Answer all categories to submit — ${votableCategories.length - answeredCount} remaining`}
                </span>
              </div>
            </div>
            <Button
              variant="primary"
              className="w-full sm:w-auto"
              disabled={!allAnswered}
              loading={voteMutation.isPending}
              onClick={() => voteMutation.mutate()}
            >
              <span className="material-symbols-outlined text-lg">how_to_reg</span>
              Submit ballot
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return null
}

export default function Awards() {
  useDocumentMeta({ page: 'awards' })
  const banner = usePageBanner('awards')

  return (
    <div>
      <PageBanner
        images={banner?.image_urls}
        transition={banner?.transition}
        intervalSeconds={banner?.interval_seconds}
        title={banner?.title ?? 'Annual Awards'}
        subtitle={banner?.subtitle ?? 'Nominate, vote, and celebrate the outstanding members of the department.'}
      />
      <AwardsBody />
    </div>
  )
}
