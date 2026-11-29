import { STAGE_LABELS } from '../../../lib/hodView'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * eFootball is a knockout ladder, not a league. The plan explicitly drops the table here: a group table rendered
 * on a pure-knockout sport is an empty table, and it is exactly the "same page, different columns" problem this
 * work exists to remove.
 */
export default function EfootballLadder({ ctx }) {
  const { results, teamsById } = ctx
  const rounds = results?.bracket?.rounds ?? []
  if (rounds.length === 0) {
    return (
      <SportPanel title="Ladder" note="Knockout">
        <MissingDetail>The knockout ladder has not been drawn yet.</MissingDetail>
      </SportPanel>
    )
  }

  return (
    <SportPanel title="Ladder" note="Who advances">
      <div className="flex flex-col gap-4">
        {rounds.map((round) => (
          <div key={round.stage}>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600">
              {STAGE_LABELS[round.stage] ?? round.stage}
            </h3>
            <ul className="flex flex-col divide-y divide-hairline">
              {round.matches.map((match) => {
                const home = match.home_team || teamsById.get(match.home_team_id)
                const away = match.away_team || teamsById.get(match.away_team_id)
                return (
                  <li key={match.slot} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <TeamName
                        team={home}
                        fallback={`Slot ${match.slot}`}
                        className={match.winner === 'home' ? 'font-bold text-ink-900' : 'text-ink'}
                      />
                      <TeamName
                        team={away}
                        fallback={`Slot ${match.slot}`}
                        className={match.winner === 'away' ? 'font-bold text-ink-900' : 'text-ink'}
                      />
                    </span>
                    <span className="shrink-0 text-right font-mono text-xs tabular-nums text-ink-muted">
                      {match.home_score ?? '—'}
                      <br />
                      {match.away_score ?? '—'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </SportPanel>
  )
}
