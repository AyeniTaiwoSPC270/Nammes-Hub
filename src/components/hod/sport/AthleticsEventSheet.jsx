import { teamLabel } from '../../../../api/_lib/hodStandings.js'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Athletics has no fixtures and no bracket: you race once, you are placed, and the placement is the whole result.
 * The event sheet is that placing list. A fixture list here would show matches that were never meant to exist.
 */
export default function AthleticsEventSheet({ ctx }) {
  const { results, teamsById } = ctx
  const placements = results?.placements ?? []
  if (placements.length === 0) {
    return (
      <SportPanel title="Event sheet" note="Finishing order">
        <MissingDetail>The finishing order has not been recorded yet.</MissingDetail>
      </SportPanel>
    )
  }

  return (
    <SportPanel title="Event sheet" note="Placing and points">
      <ol className="flex flex-col divide-y divide-hairline">
        {placements.map((row) => (
          <li key={row.team_id} className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-3">
              <span className="w-6 shrink-0 font-mono text-sm font-bold text-ink-muted">{row.place}</span>
              <span className="truncate text-sm font-semibold text-ink-900">
                {teamLabel(teamsById.get(row.team_id))}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {row.mark && <span className="font-mono text-xs text-ink-muted">{row.mark}</span>}
              {row.place <= 3 && (
                <span className="material-symbols-outlined text-base text-orange-600" aria-hidden="true">
                  military_tech
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </SportPanel>
  )
}
