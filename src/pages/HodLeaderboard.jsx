import { Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonTable } from '../components/ui/Skeleton'
import { BackLink, SectionHeading } from '../components/hod/HodPrimitives'
import { useHodEditionQuery } from '../data/hod'
import { HOD_FAN_QUERY_KEY, fetchMyPosition, useHodFanFlag, useLeaderboardQuery } from '../data/hodFan'

const TOP = 50

function Row({ row, highlight }) {
  return (
    <tr className={highlight ? 'bg-orange-100' : 'hover:bg-surface-low'}>
      <td className="px-3 py-3 font-mono text-sm text-ink-muted">{row.position}</td>
      <td className="px-3 py-3 text-sm font-semibold text-ink-900">{row.nickname}</td>
      <td className="px-3 py-3 text-sm text-ink-muted">{row.level} Level</td>
      <td className="px-3 py-3 text-right font-display text-lg font-bold tabular-nums text-ink-900">{row.points}</td>
      <td className="px-3 py-3 text-right text-sm tabular-nums text-ink">{row.exacts}</td>
      <td className="px-3 py-3 text-right text-sm tabular-nums text-ink-muted">{row.played}</td>
    </tr>
  )
}

export default function HodLeaderboard() {
  const enabled = useHodFanFlag()
  const editionQuery = useHodEditionQuery()
  const editionId = editionQuery.data?.edition?.id ?? null
  const board = useLeaderboardQuery(editionId)
  const meQuery = useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'me', editionId ?? 'none'],
    queryFn: () => fetchMyPosition(editionId),
    enabled: Boolean(editionId),
  })

  if (!enabled) return <Navigate to="/hod-games" replace />

  const rows = board.data ?? []
  const top = rows.slice(0, TOP)
  const me = meQuery.data
  const meOutside = me && !top.some((row) => row.position === me.position)

  return (
    <div className="mx-auto max-w-[880px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <div className="mt-4">
        <SectionHeading
          title="Prediction league"
          note={`Top ${TOP}. Exact score 5 points, correct result 2.`}
        />
      </div>

      {board.isLoading ? (
        <SkeletonTable columns={6} rows={8} />
      ) : board.isError ? (
        <ErrorState message="The leaderboard could not be loaded." onRetry={board.refetch} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="workspace_premium"
          title="The league table is empty"
          description="It opens when the first match is marked final and the predictions start scoring."
        />
      ) : (
        <div className="nm-table-wrap overflow-x-auto rounded-lg border border-hairline bg-surface">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {['#', 'Nickname', 'Level', 'Points', 'Exact', 'Played'].map((heading, index) => (
                  <th
                    key={heading}
                    className={[
                      'border-b border-hairline bg-surface-low px-3 py-2.5 font-body text-xs font-semibold uppercase tracking-[.05em] text-ink',
                      index >= 3 ? 'text-right' : 'text-left',
                    ].join(' ')}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {top.map((row) => (
                <Row key={`${row.position}:${row.nickname}`} row={row} highlight={me?.position === row.position} />
              ))}
              {meOutside && (
                <>
                  <tr>
                    <td colSpan={6} className="border-b border-hairline px-3 py-1.5 text-center text-xs text-ink-muted">
                      ···
                    </td>
                  </tr>
                  <Row row={me} highlight />
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-ink-muted">
        Hidden entries are left out by the organisers. Ties go to exact hits, then the earlier entry.
      </p>
    </div>
  )
}
