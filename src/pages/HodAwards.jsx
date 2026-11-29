import { Navigate } from 'react-router-dom'
import { teamLabel } from '../../api/_lib/hodStandings.js'
import { matchRules, presetFor } from '../../api/_lib/hodPresets.js'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import HodNav from '../components/hod/HodNav'
import { BackLink, Eyebrow, SectionHeading } from '../components/hod/HodPrimitives'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { usePotmWinnersQuery } from '../data/hodFan'
import { useEditionEventsQuery, useHodAwardsQuery } from '../data/hodStats'
import { champions, playerRows, potmLeaders, topScorer } from '../../api/_lib/hodStats.js'
import { overallRows } from '../lib/hodView'

function AwardCard({ icon, title, name, detail, photo, tone = 'auto' }) {
  return (
    <article
      className={[
        'flex gap-4 rounded-lg border p-4',
        tone === 'special' ? 'border-orange-200 bg-orange-50' : 'border-hairline bg-surface',
      ].join(' ')}
    >
      {photo ? (
        <img src={photo} alt="" loading="lazy" className="h-16 w-16 rounded-md object-cover" />
      ) : (
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-green-900 text-white">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">
            {icon}
          </span>
        </span>
      )}
      <div className="min-w-0">
        <h3 className="text-xs font-bold uppercase tracking-[.05em] text-orange-600">{title}</h3>
        <p className="mt-0.5 truncate text-lg font-bold text-ink-900">{name}</p>
        {detail && <p className="mt-1 text-sm leading-snug text-ink-muted">{detail}</p>}
      </div>
    </article>
  )
}

export default function HodAwards() {
  const enabled = useHodFlag()
  const query = useHodEditionQuery()
  const bundle = query.data
  const editionId = bundle?.edition?.id ?? null
  const eventsQuery = useEditionEventsQuery(enabled ? (bundle?.matches ?? []).map((match) => match.id) : [])
  const winnersQuery = usePotmWinnersQuery(enabled ? editionId : null)
  const awardsQuery = useHodAwardsQuery(enabled ? editionId : null)

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonCard />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The HOD awards could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="military_tech"
          title="HOD Games — coming soon"
          description="Awards will appear here once the edition has results."
        />
      </div>
    )
  }

  const rows = playerRows(bundle, { events: eventsQuery.data ?? [], winners: winnersQuery.data ?? [] })
  const trophyRows = champions(bundle, (sport) => matchRules(sport.preset))
  const goldenBoot = topScorer(rows)
  const fanFavourite = potmLeaders(rows, 1)[0] ?? null
  const bestLevel = overallRows(bundle)[0] ?? null
  const curated = awardsQuery.data ?? []

  const auto = []
  for (const row of trophyRows) {
    auto.push({
      key: `champion-${row.sport.id}`,
      icon: row.sport.icon || 'trophy',
      title: `${row.sport.name} champion`,
      name: row.label,
      detail: presetFor(row.sport.preset).label,
    })
  }
  if (goldenBoot) {
    auto.push({
      key: 'golden-boot',
      icon: 'sports_soccer',
      title: 'Golden boot',
      name: goldenBoot.player.full_name,
      detail: `${goldenBoot.level}L · ${goldenBoot.goals} ${goldenBoot.goals === 1 ? 'goal' : 'goals'} in ${goldenBoot.sport?.name ?? 'the games'}`,
    })
  }
  if (fanFavourite) {
    auto.push({
      key: 'fan-favourite',
      icon: 'workspace_premium',
      title: 'Fan favourite',
      name: fanFavourite.player.full_name,
      detail: `${fanFavourite.level}L · ${fanFavourite.potm} Player of the Match ${fanFavourite.potm === 1 ? 'win' : 'wins'}`,
    })
  }
  if (bestLevel) {
    auto.push({
      key: 'best-level',
      icon: 'groups',
      title: 'Best level',
      name: teamLabel((bundle.teams ?? []).find((team) => team.id === bestLevel.team_id)),
      detail: `${bestLevel.points} overall points`,
    })
  }

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <header className="mt-4">
        <Eyebrow>Awards</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">The honours</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Champions, the golden boot and the fan favourite are read from the results and the vote. The rest are
          chosen by the organisers.
        </p>
      </header>

      <HodNav className="mt-6" />

      <div className="mt-10 flex flex-col gap-12">
        <section>
          <SectionHeading title="Decided by the games" note="Updated as results are marked final" />
          {auto.length === 0 ? (
            <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
              No result has been decided yet, so there is nothing to award.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {auto.map((award) => (
                <AwardCard
                  key={award.key}
                  icon={award.icon}
                  title={award.title}
                  name={award.name}
                  detail={award.detail}
                />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionHeading title="Organisers' awards" note="Chosen by the HOD team" />
          {curated.length === 0 ? (
            <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
              No organiser awards have been published yet.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {curated.map((award) => {
                const player = (bundle.teams ?? [])
                  .flatMap((team) => team.players ?? [])
                  .find((row) => row.id === award.player_id)
                const team = (bundle.teams ?? []).find((row) => row.id === award.team_id)
                const name = player?.full_name || (team ? teamLabel(team) : null) || award.awardee || 'TBA'
                return (
                  <AwardCard
                    key={award.id}
                    icon="military_tech"
                    title={award.title}
                    name={name}
                    detail={award.citation}
                    photo={award.photo_url}
                    tone="special"
                  />
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
