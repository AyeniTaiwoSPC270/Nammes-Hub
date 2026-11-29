import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Basketball is a quarter box score. The match total is the sum of four quarters, so the page shows the quarters
 * as columns rather than reprinting the total as a scoreline — which is what made it read as football before.
 */
export default function BasketballBoxScore({ ctx }) {
  const { headline, home, away, segmentsFor } = ctx
  if (!headline) {
    return (
      <SportPanel title="Box score" note="Quarter by quarter">
        <MissingDetail>No fixture has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const quarters = segmentsFor(headline.id)
  return (
    <SportPanel title="Box score" note={`${quarters.length} of 4 quarters recorded`}>
      {quarters.length === 0 ? (
        <MissingDetail>Quarter detail has not been entered. The match total is still on the fixture list.</MissingDetail>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="border-b border-hairline py-2 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
                  Level
                </th>
                {quarters.map((quarter) => (
                  <th
                    key={quarter.segment_no}
                    className="border-b border-hairline py-2 text-right font-body text-xs font-semibold uppercase tracking-[.05em] text-ink"
                  >
                    {quarter.segment_no > 4 ? 'OT' : `Q${quarter.segment_no}`}
                  </th>
                ))}
                <th className="border-b border-hairline py-2 text-right font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                { team: home, score: headline.home_score },
                { team: away, score: headline.away_score },
              ].map(({ team, score }) => (
                <tr key={team?.id ?? score}>
                  <td className="border-b border-hairline py-2 pr-3 font-semibold text-ink-900">
                    <TeamName team={team} />
                  </td>
                  {quarters.map((quarter) => (
                    <td
                      key={quarter.segment_no}
                      className="border-b border-hairline py-2 text-right tabular-nums text-ink"
                    >
                      {team?.id === headline.home_team_id ? formatScore(quarter.home) : formatScore(quarter.away)}
                    </td>
                  ))}
                  <td className="border-b border-hairline py-2 text-right font-bold tabular-nums text-ink-900">
                    {formatScore(score)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SportPanel>
  )
}
