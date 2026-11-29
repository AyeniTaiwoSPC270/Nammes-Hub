import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Volleyball is a set chain. A 3-1 is three sets won, and the 25-23 / 19-25 numbers sit beside it as the chain
 * that produced it — an aggregate "goals" column would be a number nobody on the court recognises.
 */
export default function VolleyballSetLadder({ ctx }) {
  const { matches, teamsById, segmentsFor } = ctx
  const played = matches.filter((match) => match.home_score != null)
  if (played.length === 0) {
    return (
      <SportPanel title="Set ladder" note="Sets in order">
        <MissingDetail>No sets have been recorded yet.</MissingDetail>
      </SportPanel>
    )
  }

  return (
    <SportPanel title="Set ladder" note="Every match, set by set">
      <ol className="flex flex-col divide-y divide-hairline">
        {played.map((match) => {
          const sets = segmentsFor(match.id)
          const home = teamsById.get(match.home_team_id)
          const away = teamsById.get(match.away_team_id)
          return (
            <li key={match.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm font-semibold text-ink-900">
                {home?.name ?? 'TBD'} <span className="font-normal text-ink-muted">v</span> {away?.name ?? 'TBD'}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {sets.length === 0 ? (
                  <span className="text-xs text-ink-muted">Set detail not entered</span>
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {sets.map((set) => {
                      const homeWon = Number(set.home) > Number(set.away)
                      return (
                        <span
                          key={set.segment_no}
                          className={[
                            'rounded-sm border px-1.5 py-0.5 font-mono text-xs tabular-nums',
                            homeWon
                              ? 'border-orange-500 bg-orange-100 text-orange-600'
                              : 'border-hairline bg-surface-low text-ink-muted',
                          ].join(' ')}
                        >
                          {formatScore(set.home)}–{formatScore(set.away)}
                        </span>
                      )
                    })}
                  </span>
                )}
                <span className="rounded-md bg-green-900 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
                  {formatScore(match.home_score)}–{formatScore(match.away_score)}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
    </SportPanel>
  )
}
