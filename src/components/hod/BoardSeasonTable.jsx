import { teamLabel } from '../../../api/_lib/hodStandings.js'

// A four-level board's season, one line per level. The numbers come from `boardSeason`, which is also what the
// overall cup reads, so the page and the cup cannot disagree about who is top.
export default function BoardSeasonTable({ season, teamsById, isScore }) {
  if (!season || season.rows.length === 0) {
    return (
      <p className="text-sm text-ink-muted">
        No board games recorded yet. Each table seats all four levels and the finishing order is entered by the
        organisers.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-hairline">
      <table className="w-full text-sm">
        <thead className="bg-surface-low text-left text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="px-3 py-2 font-semibold">#</th>
            <th className="px-3 py-2 font-semibold">Level</th>
            <th className="px-3 py-2 text-right font-semibold">Played</th>
            <th className="px-3 py-2 text-right font-semibold">{isScore ? 'Score' : 'Points'}</th>
          </tr>
        </thead>
        <tbody>
          {season.rows.map((row) => {
            const team = teamsById?.[row.teamId]
            return (
              <tr key={row.teamId} className="border-t border-hairline">
                <td className="px-3 py-2 tabular-nums text-ink-muted">{row.place}</td>
                <td className="px-3 py-2 font-semibold text-ink-900">
                  {team ? teamLabel(team) : row.teamId.slice(0, 8)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-ink-muted">{row.played}</td>
                <td className="px-3 py-2 text-right tabular-nums font-bold text-ink-900">{row.points}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
