import { useMemo } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { representativeNoun } from '../../api/_lib/hodPresets.js'
import { teamLabel } from '../../api/_lib/hodStandings.js'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import BoardSeasonTable from '../components/hod/BoardSeasonTable'
import Bracket from '../components/hod/Bracket'
import FixtureList from '../components/hod/FixtureList'
import { BackLink, SectionHeading } from '../components/hod/HodPrimitives'
import SquadList from '../components/hod/SquadList'
import StandingsTable from '../components/hod/StandingsTable'
import SportShell from '../components/hod/sport/SportShell'
import { SPORT_LAYOUT_BODIES } from '../components/hod/sport'
import { rosterBySide } from '../components/hod/sport/seats'
import { useHodEditionQuery, useHodFlag, useSportSegmentsQuery } from '../data/hod'
import { useBallotIndexQuery, useHodFanFlag, usePotmWinnersQuery } from '../data/hodFan'
import {
  boardSeasonForSport,
  headlineMatch,
  openBallotMatchIds,
  sportFormatLine,
  sportPreset,
  sportResults,
  sportStatus,
  teamsForSport,
} from '../lib/hodView'
import { sportLayout, sportSections } from '../lib/sportLayout'

export default function HodSport() {
  const { sport: slug } = useParams()
  const enabled = useHodFlag()
  const fanEnabled = useHodFanFlag()
  const query = useHodEditionQuery()
  const winnersQuery = usePotmWinnersQuery(fanEnabled ? query.data?.edition?.id : null)
  const ballotsQuery = useBallotIndexQuery(fanEnabled ? (query.data?.matches ?? []).map((match) => match.id) : [])
  const voteOpen = openBallotMatchIds(ballotsQuery.data ?? [], query.data?.matches ?? [])

  const sportsMatches = useMemo(() => {
    const bundle = query.data
    if (!bundle) return []
    const sport = bundle.sports.find((row) => row.slug === slug)
    if (!sport) return []
    return bundle.matches.filter((match) => match.sport_id === sport.id)
  }, [query.data, slug])

  // One read for the whole page: a set ladder, a box score or a board grid needs every match's segments, not one.
  const segmentsQuery = useSportSegmentsQuery(sportsMatches.map((match) => match.id))
  const segmentsByMatch = useMemo(() => {
    const grouped = new Map()
    for (const row of segmentsQuery.data ?? []) {
      if (!grouped.has(row.match_id)) grouped.set(row.match_id, [])
      grouped.get(row.match_id).push(row)
    }
    for (const rows of grouped.values()) rows.sort((a, b) => a.segment_no - b.segment_no)
    return grouped
  }, [segmentsQuery.data])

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
  // A four-level sport has no fixtures; this is its season, and `sportResults` ranks it the same way.
  const boardSeason = boardSeasonForSport(bundle, sport)
  const status = sportStatus(bundle, sport)
  const isPlacing = sport.format?.kind === 'placing'
  const isLeague = sport.format?.kind === 'league'
  const qualifiers = sport.format?.kind === 'group_knockout' ? Number(sport.format.qualifiers) || 0 : 0
  const winnerId = results.complete ? results.placements?.[0]?.team_id : null
  const winner = winnerId ? teamsById.get(winnerId) : null
  const potmByMatch = new Map((winnersQuery.data ?? []).map((row) => [row.match_id, row]))
  const preset = sportPreset(sport)

  const layout = sportLayout(sport)
  const sections = sportSections(sport)
  const Body = SPORT_LAYOUT_BODIES[layout] ?? SPORT_LAYOUT_BODIES.matchday

  const headline = headlineMatch(bundle, sport)
  const home = headline ? teamsById.get(headline.home_team_id) : null
  const away = headline ? teamsById.get(headline.away_team_id) : null
  const segmentsFor = (matchId) => segmentsByMatch.get(matchId) ?? []

  const ctx = {
    sport,
    preset,
    matches,
    teams,
    teamsById,
    results,
    headline,
    home,
    away,
    segmentsFor,
    gamesFor: (match) => segmentsFor(match?.id),
    roster: rosterBySide(home, away),
    isLive: (match) => match?.status === 'live',
  }

  const hasTable = sections.includes('table')
  const hasFixtures = sections.includes('fixtures')
  const hasBracket = sections.includes('bracket')
  const solo = sections.length === 1

  return (
    <SportShell
      sport={sport}
      formatLine={sportFormatLine(bundle, sport)}
      status={status}
      fanEnabled={fanEnabled}
      results={results}
      winner={winner}
      isPlacing={isPlacing}
      isLeague={isLeague}
    >
      <div className={solo ? 'mt-8' : 'mt-8 grid gap-6 lg:grid-cols-3'}>
        <div className={solo ? '' : 'flex flex-col gap-8 lg:col-span-2'}>
          <Body ctx={ctx} />

          {boardSeason && (
            <section>
              <SectionHeading
                title="Board table"
                note={
                  boardSeason.games === 0
                    ? 'No games yet'
                    : `${boardSeason.games} game${boardSeason.games === 1 ? '' : 's'} recorded`
                }
              />
              <BoardSeasonTable season={boardSeason} teamsById={teamsById} isScore={preset.slug === 'scrabble'} />
            </section>
          )}

          {hasTable && (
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

          {hasFixtures && (
            <section>
              <SectionHeading
                title={isPlacing ? 'Placings' : 'Fixtures & results'}
                note={isPlacing ? 'Recorded by the organisers' : undefined}
              />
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

        {!solo && (
          <aside className="flex flex-col gap-6">
            {hasBracket && (
              <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink-900">Cup</h2>
                  <span className="text-xs text-ink-muted">Knockout</span>
                </div>
                <Bracket bracket={results.bracket} teamsById={teamsById} />
              </section>
            )}
            <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-ink-900">Squads</h2>
                <span className="text-xs text-ink-muted">
                  {sport.representatives ?? preset.representatives}{' '}
                  {representativeNoun(preset.slug, sport.representatives ?? preset.representatives)} a level
                </span>
              </div>
              <SquadList teams={teams} sport={sport} />
            </section>
            {results.complete && winner && (
              <p className="text-xs text-ink-muted">
                {isPlacing ? 'First place' : isLeague ? 'League winner' : 'Champions'}: {teamLabel(winner)}
              </p>
            )}
          </aside>
        )}
      </div>
    </SportShell>
  )
}
