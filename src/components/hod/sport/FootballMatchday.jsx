import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Football is the reference layout the docx describes: the next match is the page, and the half-by-half
 * scoreline is how a visitor reads it. Every other sport deliberately drops at least one of those ideas.
 */
export default function FootballMatchday({ ctx }) {
  const { headline, home, away, segmentsFor, isLive } = ctx
  if (!headline) {
    return (
      <SportPanel title="Matchday" note="Next fixture">
        <MissingDetail>No fixture has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const halves = segmentsFor(headline.id)
  return (
    <SportPanel title={isLive(headline) ? 'Live match' : 'Matchday'} note="Half by half">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="min-w-0 text-right text-base font-bold text-ink-900">
          <TeamName team={home} className="block truncate" />
        </div>
        <span className="whitespace-nowrap rounded-md bg-surface-low px-3 py-1 font-display text-2xl font-bold tabular-nums text-ink-900">
          {headline.home_score == null
            ? 'v'
            : `${formatScore(headline.home_score)} – ${formatScore(headline.away_score)}`}
        </span>
        <div className="min-w-0 text-base font-bold text-ink-900">
          <TeamName team={away} className="block truncate" />
        </div>
      </div>

      {halves.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Half-by-half detail has not been entered.</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {halves.map((half) => (
            <div key={half.segment_no} className="rounded-md border border-hairline px-3 py-2">
              <span className="block text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                {half.segment_no === 1 ? 'First half' : half.segment_no === 2 ? 'Second half' : `Half ${half.segment_no}`}
              </span>
              <span className="font-display text-lg font-bold tabular-nums text-ink-900">
                {formatScore(half.home)} – {formatScore(half.away)}
              </span>
            </div>
          ))}
        </div>
      )}

      {isLive(headline) && <p className="mt-3 text-sm font-semibold text-orange-600">In play now.</p>}
    </SportPanel>
  )
}
