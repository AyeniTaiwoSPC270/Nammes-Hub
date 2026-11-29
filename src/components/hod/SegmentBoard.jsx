import { formatScore } from '../../../api/_lib/hodPresets.js'
import { teamLabel } from '../../../api/_lib/hodStandings.js'

/**
 * The detail behind a result: the halves of a football match, the quarters of a basketball game, the five
 * boards of a chess tie, the sets of a volleyball match or the maps of a Call of Duty series.
 *
 * One component for all ten sports is deliberate. The only thing that changes is the preset's word for a
 * segment; if chess grew its own table, a correction to how ½ is displayed would land in one of them and
 * the other nine would keep the bug.
 */
export default function SegmentBoard({ segments = [], preset, home, away }) {
  const rows = [...segments]
    .filter((row) => row.home != null || row.away != null)
    .sort((a, b) => a.segment_no - b.segment_no)
  if (rows.length === 0) return null

  return (
    <div className="nm-table-wrap overflow-x-auto">
      <table className="w-full border-collapse overflow-hidden rounded-sm border border-hairline font-body">
        <thead>
          <tr>
            <th className="border-b border-hairline bg-surface-low px-3 py-2.5 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
              {preset.segments.label}
            </th>
            <th className="border-b border-hairline bg-surface-low px-3 py-2.5 text-right font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
              {teamLabel(home)}
            </th>
            <th className="border-b border-hairline bg-surface-low px-3 py-2.5 text-right font-body text-xs font-semibold uppercase tracking-[.05em] text-ink">
              {teamLabel(away)}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id ?? row.segment_no} className="hover:bg-surface-low">
              <td className="border-b border-hairline px-3 py-2.5 text-sm text-ink-muted">
                {preset.segments.label} {row.segment_no}
                {row.note && <span className="ml-2 text-xs">{row.note}</span>}
              </td>
              <td className="border-b border-hairline px-3 py-2.5 text-right text-sm tabular-nums text-ink">
                {formatScore(row.home)}
              </td>
              <td className="border-b border-hairline px-3 py-2.5 text-right text-sm tabular-nums text-ink">
                {formatScore(row.away)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
