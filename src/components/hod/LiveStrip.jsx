import { clockState } from '../../../api/_lib/hodClock.js'
import { stageLabel } from '../../lib/hodView'
import MatchRow from './MatchRow'
import ShareResult from './ShareResult'
import { SectionHeading } from './HodPrimitives'

/**
 * The venue's pulse: matches in progress, then anything finalised in the last six hours. Recent
 * results stay because the page is read on a phone between events, where "what just happened" is the
 * question; a strip that only ever showed `live` would be empty most of the afternoon.
 */
export default function LiveStrip({ matches, teamsById, sportsById, potmByMatch, predictBase, voteOpen, edition }) {
  return (
    <section>
      <SectionHeading
        title="Live now"
        note="Scores appear the moment an admin saves them at the venue."
        action={
          matches.length > 0 ? (
            <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
              {matches.filter((match) => match.status === 'live').length} live ·{' '}
              {matches.filter((match) => match.status === 'final').length} just finished
            </span>
          ) : null
        }
      />
      {matches.length === 0 ? (
        <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
          No match is live right now. Fixtures and results are below.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {matches.map((match) => {
            const sport = sportsById.get(match.sport_id)
            const home = teamsById.get(match.home_team_id)
            const away = teamsById.get(match.away_team_id)
            const decided = match.status === 'final' && match.home_score != null
            return (
              <MatchRow
                key={match.id}
                match={match}
                home={home}
                away={away}
                sport={sport}
                stageText={`${sport?.name ?? 'Match'} · ${stageLabel(match.stage, match.slot)}`}
                clockLabel={clockState({ match, sport }).shortLabel}
                matchTo={`/hod-games/match/${match.id}`}
                potm={potmByMatch?.get(match.id)?.display_name ?? null}
                predictTo={predictBase && match.status === 'scheduled' ? `${predictBase}#${match.id}` : null}
                voteTo={voteOpen?.has(match.id) ? `/hod-games/vote/${match.id}` : null}
                share={
                  decided && home && away && sport && edition ? (
                    <ShareResult edition={edition} sport={sport} match={match} home={home} away={away} />
                  ) : null
                }
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
