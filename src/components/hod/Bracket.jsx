import { STAGE_LABELS } from '../../lib/hodView'
import { TeamName } from './HodPrimitives'

function Side({ label, team, score, won }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <TeamName team={team} fallback={label} className={won ? 'font-bold text-ink-900' : 'text-ink'} />
      <span className={['tabular-nums', won ? 'font-bold text-ink-900' : 'text-ink-muted'].join(' ')}>{score}</span>
    </div>
  )
}

/**
 * The bracket as stacked rounds, not a drawn connector diagram. The spec puts connector lines out of
 * scope, and a stacked list stays readable at 390px where a scaled diagram does not.
 */
export default function Bracket({ bracket, teamsById }) {
  if (!bracket || bracket.rounds.length === 0) {
    return <p className="text-sm text-ink-muted">The knockout bracket is not set up yet.</p>
  }

  return (
    <div className="flex flex-col gap-5">
      {bracket.rounds.map((round) => (
        <section key={round.stage}>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600">
            {round.stage === 'final' ? 'Final' : round.matches.length > 1 ? `${STAGE_LABELS[round.stage]}s` : STAGE_LABELS[round.stage]}
          </h3>
          <div className="flex flex-col gap-2">
            {round.matches.map((match) => {
              const home = match.home_team || teamsById.get(match.home_team_id)
              const away = match.away_team || teamsById.get(match.away_team_id)
              return (
                <div key={match.slot} className="rounded-md border border-hairline bg-surface p-3">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[.04em] text-ink-muted">
                    {round.stage === 'final' ? 'Final' : `${STAGE_LABELS[round.stage]} ${match.slot}`}
                  </div>
                  <div className="flex flex-col gap-1">
                    <Side label="TBD" team={home} score={match.home_score ?? '—'} won={match.winner === 'home'} />
                    <Side
                      label="TBD"
                      team={away}
                      score={match.away_score ?? '—'}
                      won={match.winner === 'away'}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ))}

      {bracket.third && (
        <section>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600">Third place</h3>
          <div className="rounded-md border border-hairline bg-surface p-3">
            <Side label="Loser of semi-final 1" team={bracket.third.home_team} score={bracket.third.home_score ?? '—'} won={bracket.third.winner === 'home'} />
            <div className="my-1 h-px bg-hairline" />
            <Side label="Loser of semi-final 2" team={bracket.third.away_team} score={bracket.third.away_score ?? '—'} won={bracket.third.winner === 'away'} />
          </div>
        </section>
      )}
    </div>
  )
}
