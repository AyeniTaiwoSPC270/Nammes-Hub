import { teamLabel } from '../../../api/_lib/hodStandings.js'
import { eventKind, isScoringEvent } from '../../lib/hodEvents'

/** The scoring timeline for one match: goals, cards and points, in the order they happened. */
export default function MatchTimeline({ events = [], teamsById, playersById }) {
  if (events.length === 0) {
    return (
      <p className="rounded-md border border-hairline bg-surface-low px-4 py-6 text-sm text-ink-muted">
        No goals or cards have been recorded for this match yet.
      </p>
    )
  }

  return (
    <ol className="flex flex-col">
      {events.map((event) => {
        const kind = eventKind(event.kind)
        const team = event.team_id ? teamsById?.get(event.team_id) : null
        const player = event.player_id ? playersById?.get(event.player_id) : null
        return (
          <li
            key={event.id}
            className="grid grid-cols-[2.75rem_1fr] gap-3 border-b border-hairline py-2.5 last:border-0"
          >
            <span className="pt-0.5 font-mono text-xs tabular-nums text-ink-muted">
              {event.minute == null ? '–' : `${event.minute}'`}
            </span>
            <span className="flex min-w-0 items-start gap-2">
              <span
                className={['material-symbols-outlined text-base', isScoringEvent(event.kind) ? 'text-orange-600' : 'text-ink-muted'].join(' ')}
                aria-hidden="true"
              >
                {kind.icon}
              </span>
              <span className="min-w-0">
                <span className="text-sm font-semibold text-ink-900">
                  {player?.full_name ?? kind.label}
                  {player && <span className="font-normal text-ink-muted"> · {kind.label}</span>}
                </span>
                {team && <span className="block text-xs text-ink-muted">{teamLabel(team)}</span>}
                {event.note && <span className="block text-xs text-ink-muted">{event.note}</span>}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
