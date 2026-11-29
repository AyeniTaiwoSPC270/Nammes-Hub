import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import HodNav from '../components/hod/HodNav'
import { BackLink, Eyebrow } from '../components/hod/HodPrimitives'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { usePotmWinnersQuery } from '../data/hodFan'
import { useEditionEventsQuery } from '../data/hodStats'
import { playerRows, sortPlayers } from '../../api/_lib/hodStats.js'

function PlayerTable({ rows, emptyText }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">{emptyText}</p>
    )
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-hairline bg-surface">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-hairline text-left text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">
            <th className="px-4 py-2.5">Player</th>
            <th className="px-3 py-2.5">Level</th>
            <th className="px-3 py-2.5 text-right">Goals</th>
            <th className="px-3 py-2.5 text-right">POTM</th>
            <th className="px-4 py-2.5 text-right">Cards</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.player.id} className="border-b border-hairline last:border-0">
              <td className="px-4 py-2.5 font-semibold text-ink-900">
                {row.player.full_name}
                {row.player.is_captain && (
                  <span className="ml-1.5 font-mono text-[10px] font-bold uppercase tracking-[.04em] text-orange-600">
                    C
                  </span>
                )}
              </td>
              <td className="px-3 py-2.5 font-mono text-xs text-ink-muted">{row.level}L</td>
              <td className="px-3 py-2.5 text-right font-display font-bold tabular-nums text-ink-900">{row.goals}</td>
              <td className="px-3 py-2.5 text-right font-display font-bold tabular-nums text-ink-900">{row.potm}</td>
              <td className="px-4 py-2.5 text-right font-mono text-xs text-ink-muted">
                {row.yellow > 0 && `${row.yellow}Y`}
                {row.yellow > 0 && row.red > 0 && ' · '}
                {row.red > 0 && `${row.red}R`}
                {row.yellow === 0 && row.red === 0 && '–'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function HodPlayers() {
  const enabled = useHodFlag()
  const query = useHodEditionQuery()
  const bundle = query.data
  const matchIds = (bundle?.matches ?? []).map((match) => match.id)
  const eventsQuery = useEditionEventsQuery(enabled ? matchIds : [])
  const winnersQuery = usePotmWinnersQuery(enabled && bundle?.edition ? bundle.edition.id : null)
  const [sportFilter, setSportFilter] = useState('all')

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonTable columns={5} rows={8} />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The HOD players could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="person"
          title="HOD Games — coming soon"
          description="Players will appear here once the edition is set up."
        />
      </div>
    )
  }

  const rows = playerRows(bundle, {
    events: eventsQuery.data ?? [],
    winners: winnersQuery.data ?? [],
  })
  const sportsWithPlayers = bundle.sports.filter((sport) =>
    rows.some((row) => row.sport?.id === sport.id),
  )
  const visibleSports =
    sportFilter === 'all' ? sportsWithPlayers : sportsWithPlayers.filter((sport) => sport.id === sportFilter)

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <header className="mt-4">
        <Eyebrow>Players</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">The players</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Goals come from the match centre's event timeline; POTM wins come from the fan vote. A player with
          neither is still on their level's roster.
        </p>
      </header>

      <HodNav className="mt-6" />

      {rows.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon="person"
            title="No players yet"
            description="Add players to a level's squad in the admin Squads tab and they will appear here."
          />
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSportFilter('all')}
              className={[
                'min-h-9 rounded-full border px-3 py-1 text-sm font-semibold',
                sportFilter === 'all'
                  ? 'border-brand bg-brand text-white'
                  : 'border-hairline bg-surface text-ink-muted hover:bg-surface-low',
              ].join(' ')}
            >
              All sports
            </button>
            {sportsWithPlayers.map((sport) => (
              <button
                key={sport.id}
                type="button"
                onClick={() => setSportFilter(sport.id)}
                className={[
                  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold',
                  sportFilter === sport.id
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

          <div className="mt-6 flex flex-col gap-10">
            {visibleSports.map((sport) => {
              const sportRows = sortPlayers(rows, { sportId: sport.id })
              return (
                <section key={sport.id}>
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <h2 className="text-2xl font-bold text-ink-900">{sport.name}</h2>
                    <span className="text-sm text-ink-muted">
                      {sportRows.length} with a recorded contribution
                    </span>
                  </div>
                  <PlayerTable
                    rows={sportRows}
                    emptyText={`No goals, cards or POTM wins have been recorded for ${sport.name} yet.`}
                  />
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
