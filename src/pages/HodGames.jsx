import { Link, Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton'
import LiveStrip from '../components/hod/LiveStrip'
import OverallTable from '../components/hod/OverallTable'
import SportCard from '../components/hod/SportCard'
import SponsorStrip from '../components/hod/SponsorStrip'
import { SectionHeading } from '../components/hod/HodPrimitives'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { useHodFanFlag, usePotmWinnersQuery } from '../data/hodFan'
import { editionProgress, formatEditionDates } from '../lib/hodTime'
import { liveMatches, overallRows, sportResults, sportStatus } from '../lib/hodView'
import { sanitizePlacementPoints } from '../../api/_lib/hodStandings.js'

function DayBadge({ progress }) {
  if (!progress || progress.state === 'unknown') return null
  const text =
    progress.state === 'during'
      ? `Day ${progress.day} of ${progress.total}`
      : progress.state === 'before'
        ? progress.daysUntil === 1
          ? 'Starts tomorrow'
          : `Starts in ${progress.daysUntil} days`
        : 'Finished'
  return (
    <span className="rounded-full border border-white/25 px-3 py-1 font-mono text-xs font-medium uppercase tracking-[.04em] text-white/90">
      {text}
    </span>
  )
}

export default function HodGames() {
  const enabled = useHodFlag()
  const fanEnabled = useHodFanFlag()
  const query = useHodEditionQuery()
  const winnersQuery = usePotmWinnersQuery(fanEnabled ? query.data?.edition?.id : null)

  // The kill switch hides the public page without a deploy, exactly as /calendar does. The admin tile
  // is not gated, so the edition can still be entered before the page is switched on.
  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonCard />
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
        <div className="mt-8">
          <SkeletonTable columns={6} rows={5} />
        </div>
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The HOD Games page could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  const bundle = query.data
  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="trophy"
          title="HOD Games — coming soon"
          description="The next edition is being set up. Fixtures, live scores and the points table will appear here."
        />
      </div>
    )
  }

  const { edition, sports, teams, sponsors } = bundle
  const progress = editionProgress(edition.starts_on, edition.ends_on)
  const teamsById = new Map(teams.map((team) => [team.id, team]))
  const sportsById = new Map(sports.map((sport) => [sport.id, sport]))
  const rows = overallRows(bundle)
  const complete =
    sports.length > 0 && sports.every((sport) => sportResults(bundle, sport).complete)
  const points = sanitizePlacementPoints(edition.placement_points)
  const scale = `1st ${points[1]} · 2nd ${points[2]} · 3rd ${points[3]}`
  const potmByMatch = new Map((winnersQuery.data ?? []).map((row) => [row.match_id, row]))

  return (
    <div>
      <header className="bg-green-900">
        <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6 sm:py-16">
          <div className="text-xs font-bold uppercase tracking-[.08em] text-orange-500">NAMMES HOD Games</div>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold text-white sm:text-5xl">{edition.name}</h1>
          {edition.tagline && <p className="mt-3 max-w-2xl text-base leading-relaxed text-white/80">{edition.tagline}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-white/80">
            <span>{formatEditionDates(edition.starts_on, edition.ends_on)}</span>
            <DayBadge progress={progress} />
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1080px] flex-col gap-14 px-5 py-12 sm:px-6">
        <LiveStrip
          matches={liveMatches(bundle)}
          teamsById={teamsById}
          sportsById={sportsById}
          potmByMatch={potmByMatch}
          predictBase={fanEnabled ? '/hod-games/predict' : null}
        />

        {fanEnabled && (
          <div className="flex flex-wrap gap-3">
            <Link
              to="/hod-games/predict"
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white no-underline hover:bg-brand-orange"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                how_to_vote
              </span>
              Predict the scores
            </Link>
            <Link
              to="/hod-games/leaderboard"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-hairline bg-surface px-4 py-2 text-sm font-semibold text-ink no-underline hover:bg-surface-low"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                workspace_premium
              </span>
              Leaderboard
            </Link>
          </div>
        )}

        <section>
          <SectionHeading
            title="Overall standings"
            note={`Points across all sports (${scale})`}
          />
          <OverallTable rows={rows} complete={complete} />
        </section>

        <section>
          <SectionHeading
            title="Sports"
            note="Each sport has its own fixtures, table and champion."
            action={
              sports.length > 0 ? (
                <span className="text-sm text-ink-muted">{sports.length} competitions</span>
              ) : null
            }
          />
          {sports.length === 0 ? (
            <EmptyState
              icon="groups"
              title="No sports yet"
              description="The sports for this edition will appear here once an admin adds them."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sports.map((sport) => (
                <SportCard key={sport.id} sport={sport} status={sportStatus(bundle, sport)} />
              ))}
            </div>
          )}
        </section>

        <SponsorStrip sponsors={sponsors} />

        <p className="border-t border-hairline pt-6 text-xs text-ink-muted">
          Match results are official once an admin marks them final. Kick-off times are Nigerian time
          (Africa/Lagos).
        </p>
      </div>
    </div>
  )
}
