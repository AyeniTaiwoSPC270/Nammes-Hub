import { useFunnelSummaryQuery } from '../../../../data/funnel'

// The seven moments, in the order a student meets them. Labels are the question being asked, not the
// event name: "opened an outline" is what the number means.
const STEPS = [
  { event: 'hub_view', label: 'Visited the Hub' },
  { event: 'outlines_open', label: 'Opened an outline' },
  { event: 'cgpa_calculate', label: 'Used the CGPA calculator' },
  { event: 'quiz_join', label: 'Joined a quiz' },
  { event: 'quiz_complete', label: 'Finished a quiz' },
  { event: 'cbt_submit', label: 'Submitted CBT practice' },
  { event: 'award_vote', label: 'Voted in the awards' },
]

function percent(part, whole) {
  if (!whole) return 0
  return Math.round((part / whole) * 100)
}

/**
 * The North Star card: weekly engaged students, and the seven-step funnel behind the number.
 *
 * Bars rather than a chart library: seven rows do not justify a dependency, and the card is meant to
 * be read once a week, not explored. Engaged is the same definition the RPC counts -- three or more
 * funnel events in the window, which is a student who did something rather than one who arrived.
 */
export default function FunnelCard() {
  const { data, isLoading, isError } = useFunnelSummaryQuery()
  const events = data?.events ?? {}
  const engaged = Number(data?.engaged ?? 0)
  const actives = Number(data?.actives ?? 0)
  const top = Math.max(...STEPS.map((step) => Number(events[step.event] ?? 0)), 0)

  return (
    <section className="rounded-lg border border-hairline bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-900">Weekly engaged students</h2>
          <p className="text-sm text-ink-muted">
            Three or more actions in the last seven days, counted without any personal data.
          </p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold tabular-nums text-ink-900">{engaged.toLocaleString()}</p>
          <p className="text-xs text-ink-muted">
            {actives > 0 ? `${percent(engaged, actives)}% of ${actives.toLocaleString()} active` : 'no activity yet'}
          </p>
        </div>
      </div>

      {isError ? (
        <p className="mt-4 text-sm text-ink-muted">
          The funnel is not reporting yet. Apply the funnel migration and this card fills in.
        </p>
      ) : isLoading ? (
        <p className="mt-4 text-sm text-ink-muted">Loading the funnel…</p>
      ) : top === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">No events in this window yet.</p>
      ) : (
        <ol className="mt-4 flex flex-col gap-2">
          {STEPS.map((step) => {
            const count = Number(events[step.event] ?? 0)
            return (
              <li key={step.event} className="flex items-center gap-3">
                <span className="w-40 shrink-0 truncate text-sm text-ink">{step.label}</span>
                <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-low">
                  <span
                    className="block h-full rounded-full bg-brand-orange"
                    style={{ width: `${percent(count, top)}%` }}
                    aria-hidden="true"
                  />
                </span>
                <span className="w-12 shrink-0 text-right text-sm tabular-nums text-ink-muted">
                  {count.toLocaleString()}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
