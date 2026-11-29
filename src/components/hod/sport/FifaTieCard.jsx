import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Console football is decided over two legs. The tie card is the primary object — leg 1, leg 2, the aggregate and
 * penalties — because the aggregate is the result, not either leg. This is what stops FIFA and football becoming
 * the same page: football has halves inside one match, FIFA has two matches that add up.
 */
export default function FifaTieCard({ ctx }) {
  const { headline, home, away, segmentsFor } = ctx
  if (!headline) {
    return (
      <SportPanel title="Tie" note="Two legs">
        <MissingDetail>No tie has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const legs = segmentsFor(headline.id)
  const pens = headline.home_pens != null && headline.away_pens != null

  return (
    <SportPanel title="Tie" note={pens ? 'Decided on penalties' : 'Aggregate over two legs'}>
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

      {legs.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">The legs have not been entered.</p>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-hairline">
          {legs.map((leg) => (
            <li key={leg.segment_no} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="text-ink-muted">Leg {leg.segment_no}</span>
              <span className="font-mono font-semibold tabular-nums text-ink-900">
                {formatScore(leg.home)} – {formatScore(leg.away)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {pens && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-[.04em] text-orange-600">
          Penalties {headline.home_pens}–{headline.away_pens}
        </p>
      )}
    </SportPanel>
  )
}
