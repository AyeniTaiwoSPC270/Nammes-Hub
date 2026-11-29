import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import HodNav from '../components/hod/HodNav'
import StandingsTable from '../components/hod/StandingsTable'
import { BackLink, Eyebrow, SectionHeading } from '../components/hod/HodPrimitives'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { useLeaderboardQuery, usePotmWinnersQuery } from '../data/hodFan'
import { useEditionEventsQuery } from '../data/hodStats'
import { sportPreset, sportResults, teamsForSport } from '../lib/hodView'
import { fanSummary, playerRows, sortPlayers, sportRecords } from '../../api/_lib/hodStats.js'

function RecordList({ title, rows, unit }) {
  return (
    <div className="rounded-lg border border-hairline bg-surface p-4">
      <h3 className="text-xs font-bold uppercase tracking-[.06em] text-orange-600">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">No completed matches yet.</p>
      ) : (
        <ol className="mt-2 flex flex-col divide-y divide-hairline">
          {rows.map((row, index) => (
            <li key={row.match.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-4 font-mono text-xs text-ink-muted">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-ink-900">{row.label}</span>
              <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-ink-muted">
                {row.value} {unit}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function FanPanel({ leaderboard }) {
  const summary = fanSummary(leaderboard)
  return (
    <section>
      <SectionHeading
        title="Fan league"
        note="Prediction points: 3 for an exact score, 1 for the right result."
        action={
          <Link to="/hod-games/leaderboard" className="text-sm font-semibold text-brand no-underline hover:text-brand-orange">
            Full leaderboard
          </Link>
        }
      />
      {summary.entrants === 0 ? (
        <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
          Nobody has entered a prediction yet.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Entrants', value: summary.entrants },
            { label: 'On the board', value: summary.scored },
            { label: 'Exact scores called', value: summary.exacts },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-hairline bg-surface p-4">
              <div className="text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">{stat.label}</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-ink-900">{stat.value}</div>
            </div>
          ))}
          {summary.best && (
            <div className="rounded-lg border border-hairline bg-surface p-4 sm:col-span-3">
              <div className="text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">Best predictor</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-xl font-bold text-ink-900">{summary.best.nickname}</span>
                <span className="text-sm text-ink-muted">
                  {summary.best.level}L · {summary.best.points} pts · {summary.best.exacts} exact
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export default function HodStats() {
  const enabled = useHodFlag()
  const query = useHodEditionQuery()
  const bundle = query.data
  const matchIds = (bundle?.matches ?? []).map((match) => match.id)
  const eventsQuery = useEditionEventsQuery(enabled ? matchIds : [])
  const winnersQuery = usePotmWinnersQuery(enabled && bundle?.edition ? bundle.edition.id : null)
  const leaderboardQuery = useLeaderboardQuery(enabled && bundle?.edition ? bundle.edition.id : null)
  const [selected, setSelected] = useState(null)

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonTable columns={6} rows={6} />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The HOD stats could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="insights"
          title="HOD Games — coming soon"
          description="Statistics will appear here once the edition has fixtures."
        />
      </div>
    )
  }

  const sports = bundle.sports ?? []
  // Land on a sport that actually has a result; the first sport may still be a draft with no fixtures.
  const doneIds = new Set((bundle.matches ?? []).filter((match) => match.status === 'final').map((match) => match.sport_id))
  const fallback = sports.find((sport) => doneIds.has(sport.id)) ?? sports[0] ?? null
  const active = sports.find((sport) => sport.id === selected) ?? fallback

  const playerRowsAll = playerRows(bundle, {
    events: eventsQuery.data ?? [],
    winners: winnersQuery.data ?? [],
  })

  const activeTeams = active ? teamsForSport(bundle, active.id) : []
  const teamsById = new Map(activeTeams.map((team) => [team.id, team]))
  const activeResults = active ? sportResults(bundle, active) : { standings: [] }
  const activePreset = active ? sportPreset(active) : null
  const records = active ? sportRecords(bundle, active.id) : { biggest: [], highest: [], played: 0 }
  const activePlayers = active ? sortPlayers(playerRowsAll, { sportId: active.id }).slice(0, 5) : []

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <header className="mt-4">
        <Eyebrow>Stats</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">The numbers</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Every sport counts something different, so the tables and records below follow the sport you pick.
        </p>
      </header>

      <HodNav className="mt-6" />

      {sports.length === 0 ? (
        <div className="mt-10">
          <EmptyState icon="insights" title="No sports yet" description="Statistics appear once an admin adds sports." />
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap gap-2">
            {sports.map((sport) => (
              <button
                key={sport.id}
                type="button"
                onClick={() => setSelected(sport.id)}
                aria-pressed={active?.id === sport.id}
                className={[
                  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold',
                  active?.id === sport.id
                    ? 'border-brand bg-brand text-white'
                    : 'border-hairline bg-surface text-ink-muted hover:bg-surface-low',
                ].join(' ')}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {sport.icon || 'trophy'}
                </span>
                {sport.name}
              </button>
            ))}
          </div>

          {active && (
            <div className="mt-8 flex flex-col gap-10">
              <section>
                <SectionHeading
                  title={`${active.name} table`}
                  note={
                    records.played === 0
                      ? 'No completed matches yet'
                      : `${records.played} ${records.played === 1 ? 'match' : 'matches'} completed`
                  }
                />
                {activeResults.standings?.length ? (
                  <StandingsTable
                    rows={activeResults.standings}
                    qualifiers={0}
                    teamsById={teamsById}
                    columns={activePreset.table.columns}
                  />
                ) : (
                  <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
                    This sport has no league table — its result is a recorded finishing order.
                  </p>
                )}
              </section>

              <section>
                <SectionHeading title="Match records" note="From completed matches only" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <RecordList title="Biggest win" rows={records.biggest} unit="margin" />
                  <RecordList title="Highest scoring" rows={records.highest} unit="total" />
                </div>
              </section>

              <section>
                <SectionHeading title="Players to watch" note="Goals, then POTM wins" />
                {activePlayers.length === 0 ? (
                  <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
                    No player contributions recorded for {active.name} yet. Goals come from the match centre
                    timeline and POTM wins from the fan vote.
                  </p>
                ) : (
                  <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {activePlayers.map((row, index) => (
                      <li
                        key={row.player.id}
                        className="flex items-center gap-3 rounded-lg border border-hairline bg-surface p-3"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-green-900 font-display text-sm font-bold text-white">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink-900">
                            {row.player.full_name}
                          </span>
                          <span className="text-xs text-ink-muted">{row.level}L</span>
                        </span>
                        <span className="text-right font-mono text-xs text-ink-muted">
                          {row.goals}G{row.potm > 0 ? ` · ${row.potm} POTM` : ''}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}

          <div className="mt-12 border-t border-hairline pt-10">
            <FanPanel leaderboard={leaderboardQuery.data ?? []} />
          </div>
        </>
      )}
    </div>
  )
}
