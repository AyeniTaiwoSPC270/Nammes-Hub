import { Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import HodNav from '../components/hod/HodNav'
import { BackLink, Eyebrow, SectionHeading, TeamName } from '../components/hod/HodPrimitives'
import { representativeNoun, squadFields, squadNumber } from '../../api/_lib/hodPresets.js'
import { useHodEditionQuery, useHodFlag } from '../data/hod'
import { sportFormatLine, sportPreset, sportResults, teamsForSport } from '../lib/hodView'

function Record({ row, preset }) {
  if (!row) return null
  // Basketball and volleyball award no draw, so a D column that can only ever read 0 is football's table
  // printed on a sport that cannot draw.
  const cells = [
    { label: 'P', value: row.played },
    { label: 'W', value: row.won },
    ...(preset.draw ? [{ label: 'D', value: row.drawn }] : []),
    { label: 'Pts', value: row.points },
  ]
  return (
    <dl
      className={[
        'grid gap-2 rounded-md bg-surface-low px-3 py-2 text-center',
        cells.length === 4 ? 'grid-cols-4' : 'grid-cols-3',
      ].join(' ')}
    >
      {cells.map((cell) => (
        <div key={cell.label}>
          <dt className="text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">{cell.label}</dt>
          <dd className="font-display text-lg font-bold tabular-nums text-ink-900">{cell.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function TeamCard({ team, row, sport }) {
  const players = team.players ?? []
  const preset = sportPreset(sport)
  const fields = squadFields(preset.slug)
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-hairline bg-surface p-4 shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold text-ink-900">
            <TeamName team={team} />
          </h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {players.length === 0
              ? 'Roster not entered'
              : `${players.length} ${representativeNoun(preset.slug, players.length)}`}
          </p>
        </div>
        <span className="rounded-md bg-green-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
          {team.level}L
        </span>
      </div>

      <Record row={row} preset={preset} />

      {players.length > 0 && (
        <ul className="flex flex-col divide-y divide-hairline text-sm">
          {players.map((player) => (
            <li key={player.id} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0 truncate text-ink">
                {player.full_name}
                {fields.captain && player.is_captain && (
                  <span className="ml-1.5 font-mono text-[10px] font-bold uppercase tracking-[.04em] text-orange-600">
                    C
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono text-xs text-ink-muted">
                {(fields.role && player.role) || squadNumber(preset.slug, player.jersey_no) || ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function SportTeams({ bundle, sport }) {
  const teams = teamsForSport(bundle, sport.id).sort((a, b) => a.level - b.level)
  const results = sportResults(bundle, sport)
  const standings = new Map((results.standings ?? []).map((row) => [row.team_id, row]))
  const preset = sportPreset(sport)

  if (teams.length === 0) {
    return (
      <section>
        <SectionHeading title={sport.name} note={sportFormatLine(bundle, sport)} />
        <p className="rounded-lg border border-hairline bg-surface-low px-5 py-6 text-sm text-ink-muted">
          No levels have been entered for {sport.name} yet.
        </p>
      </section>
    )
  }

  return (
    <section>
      <SectionHeading
        title={sport.name}
        note={sportFormatLine(bundle, sport)}
        action={
          <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {preset.icon}
            </span>
            {teams.length} {teams.length === 1 ? 'level' : 'levels'}
          </span>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((team) => (
          <TeamCard key={team.id} team={team} row={standings.get(team.id)} sport={sport} />
        ))}
      </div>
    </section>
  )
}

export default function HodTeams() {
  const enabled = useHodFlag()
  const query = useHodEditionQuery()

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <SkeletonTable columns={4} rows={6} />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="The HOD teams could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  const bundle = query.data
  if (!bundle) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="groups"
          title="HOD Games — coming soon"
          description="Teams will appear here once the edition is set up."
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <header className="mt-4">
        <Eyebrow>Teams</Eyebrow>
        <h1 className="mt-1 text-3xl font-bold text-ink-900 sm:text-4xl">Every level, every sport</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          {bundle.edition.name} · one entry per level in each sport, with its record and roster.
        </p>
      </header>

      <HodNav className="mt-6" />

      {bundle.sports.length === 0 ? (
        <div className="mt-10">
          <EmptyState icon="groups" title="No sports yet" description="Sports appear here once an admin adds them." />
        </div>
      ) : (
        <div className="mt-10 flex flex-col gap-12">
          {bundle.sports.map((sport) => (
            <SportTeams key={sport.id} bundle={bundle} sport={sport} />
          ))}
        </div>
      )}
    </div>
  )
}
