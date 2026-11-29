import { presetFor } from '../../../api/_lib/hodPresets.js'

const DEFAULT_COLUMNS = presetFor('football').table.columns

/**
 * The group/league table. Qualification is drawn as an orange left edge plus a label, not as a
 * background tint: a tinted row would fight the hover state and read as a different table in dark mode.
 *
 * The columns come from the sport's preset — football shows GF/GA/GD, volleyball shows sets won/lost,
 * basketball PF/PA, chess board points — so the same component is the table for every sport. The default
 * is football's set, which is what a caller with no sport in hand has always rendered.
 */
export default function StandingsTable({ rows, qualifiers = 0, teamsById, columns = DEFAULT_COLUMNS }) {
  if (rows.length === 0) {
    return <p className="text-sm text-ink-muted">No group matches have been played yet.</p>
  }

  return (
    <div className="nm-table-wrap overflow-x-auto">
      <table className="w-full border-collapse overflow-hidden rounded-sm border border-hairline font-body">
        <thead>
          <tr>
            <th className="border-b border-hairline bg-surface-low px-3 py-2.5 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
              Level
            </th>
            {columns.map((column) => (
              <th
                key={column.key}
                className="border-b border-hairline bg-surface-low px-3 py-2.5 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const qualified = index < qualifiers
            const team = teamsById.get(row.team_id)
            return (
              <tr key={row.team_id} className="transition-colors hover:bg-surface-low">
                <td
                  className={[
                    'border-b border-hairline px-3 py-3 text-sm text-ink-900',
                    qualified ? 'border-l-2 border-l-orange-500 font-semibold' : '',
                  ].join(' ')}
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    {team?.name || `${row.level} Level`}
                    {qualified && (
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[.03em] text-orange-600">
                        Qualified
                      </span>
                    )}
                  </span>
                </td>
                {columns.map((column) => {
                  const value = row[column.key]
                  return (
                    <td
                      key={column.key}
                      className={[
                        'border-b border-hairline px-3 py-3 text-sm tabular-nums',
                        column.strong ? 'font-bold text-ink-900' : 'text-ink',
                      ].join(' ')}
                    >
                      {column.signed && Number(value) > 0 ? `+${value}` : value}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
