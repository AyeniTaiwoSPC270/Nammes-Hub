import { Link, Navigate, useParams } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import MatchComments from '../components/hod/MatchComments'
import MatchLineups from '../components/hod/MatchLineups'
import MatchTimeline from '../components/hod/MatchTimeline'
import SegmentBoard from '../components/hod/SegmentBoard'
import ShareResult from '../components/hod/ShareResult'
import { BackLink, Eyebrow, SectionHeading, StatusPill } from '../components/hod/HodPrimitives'
import {
  useHodEditionQuery,
  useHodFlag,
  useMatchEventsQuery,
  useMatchPlayerStatsQuery,
  useMatchSegmentsQuery,
} from '../data/hod'
import { useHodFanFlag, usePotmWinnersQuery, useVotePageQuery } from '../data/hodFan'
import { useMatchPhotosQuery } from '../data/hodPhotos'
import { clockState } from '../../api/_lib/hodClock.js'
import { isBallotOpen } from '../../api/_lib/hodFan.js'
import { formatScore, segmentPlural, startLabel } from '../../api/_lib/hodPresets.js'
import { teamLabel } from '../../api/_lib/hodStandings.js'
import { formatKickoff } from '../lib/hodTime'
import { sportPreset, stageLabel } from '../lib/hodView'
import { useNow } from '../lib/useNow'

function InfoRow({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline py-2 last:border-0">
      <dt className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm text-ink-900">{children}</dd>
    </div>
  )
}

export default function HodMatch() {
  const { matchId } = useParams()
  const enabled = useHodFlag()
  const fanEnabled = useHodFanFlag()
  const query = useHodEditionQuery()
  const eventsQuery = useMatchEventsQuery(matchId)
  const segmentsQuery = useMatchSegmentsQuery(matchId)
  const statsQuery = useMatchPlayerStatsQuery(matchId)
  const photosQuery = useMatchPhotosQuery(matchId)
  const voteQuery = useVotePageQuery(fanEnabled ? matchId : null)
  const winnersQuery = usePotmWinnersQuery(fanEnabled ? query.data?.edition?.id : null)

  const bundle = query.data
  const match = bundle?.matches?.find((row) => row.id === matchId) ?? null
  const sport = bundle?.sports?.find((row) => row.id === match?.sport_id) ?? null
  const clock = match ? clockState({ match, sport }) : null
  const preset = sportPreset(sport)
  const now = useNow(match?.status === 'live' && clock?.enabled ? 1000 : 0)

  if (!enabled) return <Navigate to="/events" replace />

  if (query.isLoading) {
    return (
      <div className="mx-auto max-w-[960px] px-5 py-12 sm:px-6">
        <SkeletonCard />
      </div>
    )
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-[960px] px-5 py-12 sm:px-6">
        <ErrorState message="The match could not be loaded." onRetry={query.refetch} />
      </div>
    )
  }

  if (!bundle || !match) {
    return (
      <div className="mx-auto max-w-[960px] px-5 py-12 sm:px-6">
        <BackLink to="/hod-games">HOD Games</BackLink>
        <div className="mt-6">
          <EmptyState
            icon="search_off"
            title="No such match"
            description="It may have been removed from this edition, or the link is from a previous tournament."
          />
        </div>
      </div>
    )
  }

  const teamsById = new Map((bundle.teams ?? []).map((team) => [team.id, team]))
  const home = teamsById.get(match.home_team_id) ?? null
  const away = teamsById.get(match.away_team_id) ?? null
  const playersById = new Map(
    [home, away].flatMap((team) => (team?.players ?? []).map((player) => [player.id, player])),
  )
  const liveClock = match ? clockState({ match, sport, now }) : clock
  const played = match.home_score != null && match.away_score != null
  const pens = match.home_pens != null && match.away_pens != null
  const ballot = voteQuery.data?.ballot ?? null
  const tally = voteQuery.data?.tally ?? []
  const potm = (winnersQuery.data ?? []).find((row) => row.match_id === match.id) ?? null
  const canVote =
    fanEnabled && match.status === 'final' && isBallotOpen(ballot) && (voteQuery.data?.nominees ?? []).length > 0
  const revealed = Boolean(ballot?.revealed_at)

  return (
    <div className="mx-auto max-w-[960px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to={sport ? `/hod-games/${sport.slug}` : '/hod-games'}>
        {sport ? sport.name : 'HOD Games'}
      </BackLink>

      <header className="mt-4 overflow-hidden rounded-lg bg-green-900 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 sm:px-6">
          <Eyebrow tone="white">
            {sport ? `${sport.name} · ` : ''}
            {match.stage === 'third' ? 'Third-place match' : stageLabel(match.stage, match.slot)}
          </Eyebrow>
          <span className="flex items-center gap-2">
            {liveClock?.shortLabel && match.status === 'live' && (
              <span className="rounded-full border border-white/25 px-2.5 py-0.5 font-mono text-xs tabular-nums text-white/90">
                {liveClock.periodLabel} · {liveClock.shortLabel}
              </span>
            )}
            <StatusPill status={match.status} />
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-6 sm:gap-6 sm:px-6">
          <div className="min-w-0 text-right">
            <div className="text-base font-bold leading-tight sm:text-2xl">{home ? teamLabel(home) : 'TBD'}</div>
            <div className="mt-1 text-xs text-white/60">{home ? `${home.level} Level` : 'Awaiting result'}</div>
          </div>
          <div className="whitespace-nowrap rounded-md bg-white/10 px-4 py-1.5 font-display text-3xl font-bold tabular-nums sm:text-4xl">
            {played ? `${formatScore(match.home_score)} – ${formatScore(match.away_score)}` : 'v'}
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold leading-tight sm:text-2xl">{away ? teamLabel(away) : 'TBD'}</div>
            <div className="mt-1 text-xs text-white/60">{away ? `${away.level} Level` : 'Awaiting result'}</div>
          </div>
        </div>

        {pens && (
          <p className="px-5 pb-2 text-center text-sm font-semibold text-orange-500 sm:px-6">
            Penalties {match.home_pens}–{match.away_pens}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/10 px-5 py-3 text-xs text-white/70 sm:px-6">
          <span>{formatKickoff(match.starts_at)}</span>
          {match.venue && <span>· {match.venue}</span>}
          {match.note && <span>· {match.note}</span>}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-5 py-3 sm:px-6">
          {(photosQuery.data?.length ?? 0) > 0 ? (
            <a
              href="#match-photos"
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-white no-underline hover:text-orange-500"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                photo_library
              </span>
              Match photos ({photosQuery.data.length})
            </a>
          ) : (
            match.photo_url && (
              <a
                href={match.photo_url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-white no-underline hover:text-orange-500"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  photo_library
                </span>
                Match photos
              </a>
            )
          )}
          {canVote && (
            <Link
              to={`/hod-games/vote/${match.id}`}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-white no-underline hover:text-orange-500"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                how_to_vote
              </span>
              Vote for POTM
            </Link>
          )}
          {fanEnabled && match.status === 'scheduled' && (
            <Link
              to={`/hod-games/predict#${match.id}`}
              className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-white no-underline hover:text-orange-500"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                how_to_vote
              </span>
              Predict this score
            </Link>
          )}
          {match.status === 'final' && home && away && sport && (
            <span className="text-white [&_button]:text-white [&_button:hover]:text-orange-500">
              <ShareResult edition={bundle.edition} sport={sport} match={match} home={home} away={away} />
            </span>
          )}
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-8 lg:col-span-2">
          {(segmentsQuery.data?.length ?? 0) > 0 && (
            <section>
              <SectionHeading title={segmentPlural(preset.slug)} note="Recorded by the desk." />
              <SegmentBoard segments={segmentsQuery.data} preset={preset} home={home} away={away} />
            </section>
          )}

          <section>
            <SectionHeading title="Lineups" note="The squads registered for this sport." />
            <MatchLineups home={home} away={away} sport={sport} stats={statsQuery.data ?? []} />
          </section>

          <section>
            <SectionHeading title="Timeline" note="Goals, cards and points as the desk records them." />
            {eventsQuery.isLoading ? (
              <SkeletonCard />
            ) : eventsQuery.isError ? (
              <p className="rounded-md border border-hairline bg-surface-low px-4 py-6 text-sm text-ink-muted">
                The timeline could not be loaded.
              </p>
            ) : (
              <div className="rounded-lg border border-hairline bg-surface px-4 py-2 shadow-sm">
                <MatchTimeline events={eventsQuery.data ?? []} teamsById={teamsById} playersById={playersById} />
              </div>
            )}
          </section>

          <MatchComments matchId={matchId} />

          {(photosQuery.data?.length ?? 0) > 0 && (
            <section id="match-photos" className="scroll-mt-24">
              <SectionHeading title="Photos" note="From the match, uploaded by the organisers." />
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photosQuery.data.map((photo) => (
                  <li key={photo.id} className="overflow-hidden rounded-lg border border-hairline bg-surface-low">
                    <a href={photo.image_url} target="_blank" rel="noreferrer noopener" className="block">
                      <img
                        src={photo.image_url}
                        alt={photo.caption || ''}
                        loading="lazy"
                        decoding="async"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </a>
                    {photo.caption && <p className="px-2.5 py-1.5 text-xs text-ink-muted">{photo.caption}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-6">
          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <h2 className="text-lg font-bold text-ink-900">Match facts</h2>
            <dl className="mt-3">
              <InfoRow label="Competition">{sport ? sport.name : 'HOD Games'}</InfoRow>
              <InfoRow label="Stage">
                {match.stage === 'third' ? 'Third-place match' : stageLabel(match.stage, match.slot)}
              </InfoRow>
              <InfoRow label={startLabel(sport?.preset)}>
                {formatKickoff(match.starts_at, startLabel(sport?.preset))}
              </InfoRow>
              <InfoRow label="Venue">{match.venue || 'Not set'}</InfoRow>
              {liveClock?.enabled && (
                <InfoRow label="Clock">
                  {liveClock.phase === 'ready' ? 'Not started' : `${liveClock.periodLabel} · ${liveClock.label ?? '—'}`}
                </InfoRow>
              )}
              <InfoRow label="Photos">
                {(photosQuery.data?.length ?? 0) > 0 ? (
                  `${photosQuery.data.length} in the gallery`
                ) : match.photo_url ? (
                  <a
                    href={match.photo_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-semibold text-brand no-underline hover:text-brand-orange"
                  >
                    Open folder
                  </a>
                ) : (
                  'Not added'
                )}
              </InfoRow>
            </dl>
          </section>

          {(revealed || potm) && (
            <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.06em] text-orange-600">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  military_tech
                </span>
                Player of the Match
              </div>
              <p className="mt-2 text-2xl font-bold text-ink-900">
                {tally[0]?.display_name ?? potm?.display_name ?? 'Result pending'}
              </p>
              {tally.length > 1 && (
                <ul className="mt-3 flex flex-col gap-1.5 text-sm text-ink-muted">
                  {tally.slice(1, 4).map((row) => (
                    <li key={row.nominee_id ?? row.display_name} className="flex justify-between gap-3">
                      <span>{row.display_name}</span>
                      <span className="font-mono text-xs">{row.votes}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
            <h2 className="text-lg font-bold text-ink-900">Follow the games</h2>
            <div className="mt-3 flex flex-col gap-2 text-sm font-semibold">
              <Link to="/hod-games" className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  trophy
                </span>
                All sports and standings
              </Link>
              {fanEnabled && (
                <>
                  <Link
                    to="/hod-games/predict"
                    className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      how_to_vote
                    </span>
                    Predict the remaining scores
                  </Link>
                  <Link
                    to="/hod-games/leaderboard"
                    className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      workspace_premium
                    </span>
                    Prediction leaderboard
                  </Link>
                </>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
