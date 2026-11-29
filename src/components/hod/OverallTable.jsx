/**
 * The cup table. A real table with a visible header on phones too; it scrolls sideways rather than
 * stacking, because the columns are the whole point of a points table.
 *
 * "Champion" is only claimed once every sport has a finishing order. Mid-tournament the leader is
 * "Leading" — calling them champions on day two is a claim the results do not support.
 */
export default function OverallTable({ rows, complete }) {
  if (rows.length === 0) {
    return <p className="text-sm text-ink-muted">No sport has a finishing order yet.</p>
  }

  return (
    <div className="nm-table-wrap overflow-x-auto">
      <table className="w-full border-collapse overflow-hidden rounded-sm border border-hairline font-body">
        <thead>
          <tr>
            {['#', 'Level', 'Gold', 'Silver', 'Bronze', 'Points'].map((heading) => (
              <th
                key={heading}
                className="border-b border-hairline bg-surface-low px-4 py-2.5 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.level} className="transition-colors hover:bg-surface-low">
              <td className="border-b border-hairline px-4 py-3 text-sm text-ink-muted">{row.position}</td>
              <td className="border-b border-hairline px-4 py-3 text-sm font-semibold text-ink-900">
                <span className="flex items-center gap-2">
                  {row.position === 1 && (
                    <span className="material-symbols-outlined text-base text-orange-600" aria-hidden="true">
                      trophy
                    </span>
                  )}
                  {row.level} Level
                  {row.position === 1 && (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[.03em] text-orange-600">
                      {complete ? 'Champion' : 'Leading'}
                    </span>
                  )}
                </span>
              </td>
              <td className="border-b border-hairline px-4 py-3 text-sm tabular-nums text-ink">{row.golds}</td>
              <td className="border-b border-hairline px-4 py-3 text-sm tabular-nums text-ink">{row.silvers}</td>
              <td className="border-b border-hairline px-4 py-3 text-sm tabular-nums text-ink">{row.bronzes}</td>
              <td className="border-b border-hairline px-4 py-3 text-sm font-bold tabular-nums text-ink-900">
                {row.points}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
