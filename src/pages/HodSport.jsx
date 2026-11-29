import { Link, Navigate, useParams } from 'react-router-dom'
import { teamLabel } from '../../api/_lib/hodStandings.js'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import Bracket from '../components/hod/Bracket'
import FixtureList from '../components/hod/FixtureList'
import { BackLink, SectionHeading } from '../components/hod/HodPrimitives'
import SquadList from '../components/hod/SquadList'
import StandingsTable from '../components/hod/StandingsTable'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { useBallotIndexQuery, useHodFanFlag, usePotmWinnersQuery } from '../data/hodFan'
import { openBallotMatchIds, sportFormatLine, sportPreset, sportResults, sportStatus, teamsForSport } from '../lib/hodView'

function Card({ title, note, children }) {
  return (
    <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold text-ink-900">{title}</h2>
        {note && <span className="text-xs text-ink-muted">{note}</span>}
      </div>
      {children}
    </section>
  )
}

export default function HodSport() {
  const { sport: slug } = useParams()
  const enabled = useHodFlag()
  const fanEnabled = useHodFanFlag()
  const query = useHodEditionQuery()
  const winnersQuery = usePotmWinnersQuery(fanEnabled ? query.data?.edition?.id : null)
  const ballotsQuery = useBallotIndexQuery(fanEnabled ? (query.data?.matches ?? []).map((match) => match.id) : [])
  const voteOpen = openBallotMatchIds(ballotsQuery.data ?? [], query.data?.matches ?? [])

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonTable columns={8} rows={5} />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="This sport could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  const bundle = query.data
  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState icon="trophy" title="HOD Games — coming soon" description="Fixtures will appear here once the edition is set up." />
      </div>
    )
  }

  const sport = bundle.sports.find((row) => row.slug === slug)
  if (!sport) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <BackLink to="/hod-games">All sports</BackLink>
        <div className="mt-6">
          <EmptyState icon="search_off" title="No such sport" description="It may have been removed from this edition." />
        </div>
      </div>
    )
  }

  const teams = teamsForSport(bundle, sport.id)
  const teamsById = new Map(teams.map((team) => [team.id, team]))
  const matches = bundle.matches.filter((match) => match.sport_id === sport.id)
  const results = sportResults(bundle, sport)
  const status = sportStatus(bundle, sport)
  const isPlacing = sport.format?.kind === 'placing'
  const isLeague = sport.format?.kind === 'league'
  const qualifiers = sport.format?.kind === 'group_knockout' ? Number(sport.format.qualifiers) || 0 : 0
  const winnerId = results.complete ? results.placements?.[0]?.team_id : null
  const winner = winnerId ? teamsById.get(winnerId) : null
  const potmByMatch = new Map((winnersQuery.data ?? []).map((row) => [row.match_id, row]))
  const preset = sportPreset(sport)

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">All sports</BackLink>

      <header className="mt-4 flex flex-wrap items-start gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-green-900 text-white">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">
            {sport.icon || 'trophy'}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold text-ink-900 sm:text-4xl">{sport.name}</h1>
          <p className="mt-1 text-sm text-ink-muted">{sportFormatLine(bundle, sport)}</p>
          <p
            className={[
              'mt-1 text-sm font-semibold',
              status.tone === 'live' ? 'text-orange-600' : status.tone === 'done' ? 'text-success' : 'text-ink-muted',
            ].join(' ')}
          >
            {status.label}
          </p>
          {fanEnabled && (
            <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold">
              <Link to="/hod-games/predict" className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  how_to_vote
                </span>
                Predict
              </Link>
              <Link
                to="/hod-games/leaderboard"
                className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  workspace_premium
                </span>
                Leaderboard
              </Link>
            </div>
          )}
        </div>
      </header>

      {results.complete && winner && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg bg-green-900 px-5 py-4 text-white">
          <span className="material-symbols-outlined text-orange-500" aria-hidden="true">
            trophy
          </span>
          <span className="text-lg font-bold">
            {isPlacing ? 'First place' : isLeague ? 'League winner' : 'Champions'}: {teamLabel(winner)}
          </span>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-8 lg:col-span-2">
          {!isPlacing && (
            <section>
              <SectionHeading
                title={isLeague ? 'League table' : 'Group stage'}
                note={
                  sport.format?.kind === 'group_knockout'
                    ? `Top ${qualifiers} advance to the knockout`
                    : 'Every level plays every other level once'
                }
              />
              <StandingsTable
                rows={results.standings}
                qualifiers={qualifiers}
                teamsById={teamsById}
                columns={preset.table.columns}
              />
            </section>
          )}

          {isPlacing ? (
            <section>
              <SectionHeading title="Finishing order" note="Recorded by the organisers" />
              {results.placements.length === 0 ? (
                <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
                  No finishing order has been recorded yet.
                </p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {results.placements.map((row) => (
                    <li
                      key={row.team_id}
                      className="flex items-center justify-between rounded-lg border border-hairline bg-surface px-4 py-3"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-6 font-mono text-sm text-ink-muted">{row.place}</span>
                        <span className="text-sm font-semibold text-ink-900">
                          {teamLabel(teamsById.get(row.team_id))}
                        </span>
                      </span>
                      {row.place <= 3 && (
                        <span className="material-symbols-outlined text-base text-orange-600" aria-hidden="true">
                          military_tech
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ) : (
            <section>
              <SectionHeading title="Fixtures & results" />
              <FixtureList
                matches={matches}
                teamsById={teamsById}
                edition={bundle.edition}
                sport={sport}
                emptyText="No fixtures have been generated for this sport yet."
                potmByMatch={potmByMatch}
                predictBase={fanEnabled ? '/hod-games/predict' : null}
                voteOpen={fanEnabled ? voteOpen : null}
              />
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          {!isPlacing && !isLeague && (
            <Card title="Cup" note="Knockout">
              <Bracket bracket={results.bracket} teamsById={teamsById} />
            </Card>
          )}
          <Card title="Squads" note="Representatives by level">
            <SquadList teams={teams} />
          </Card>
        </aside>
      </div>
    </div>
  )
}
