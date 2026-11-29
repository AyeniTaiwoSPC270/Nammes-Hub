import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/** 1 / ½ / 0 as the word a chess player uses. */
function boardResult(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  if (n === 1) return '1'
  if (n === 0.5) return '½'
  return '0'
}

/**
 * Chess is five boards. Each board is a half-point or a full point and the match is their sum, so the page draws
 * a board per row: a 3.5-1.5 is four-and-a-half points from five games, not a scoreline.
 */
export default function ChessBoards({ ctx }) {
  const { headline, home, away, segmentsFor } = ctx
  if (!headline) {
    return (
      <SportPanel title="Board grid" note="Points per board">
        <MissingDetail>No fixture has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const boards = segmentsFor(headline.id)
  return (
    <SportPanel title="Board grid" note={`${boards.length} boards recorded`}>
      {boards.length === 0 ? (
        <MissingDetail>The boards have not been entered. The match total only says who won.</MissingDetail>
      ) : (
        <div className="flex flex-col divide-y divide-hairline">
          {boards.map((board) => {
            const homeWon = Number(board.home) > Number(board.away)
            const awayWon = Number(board.away) > Number(board.home)
            return (
              <div key={board.segment_no} className="grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-2 py-2">
                <span className="font-mono text-xs text-ink-muted">B{board.segment_no}</span>
                <span className="truncate text-sm text-ink-900">
                  <TeamName team={home} />
                </span>
                <span
                  className={[
                    'rounded-sm px-2 py-0.5 font-mono text-sm font-bold tabular-nums',
                    homeWon ? 'bg-green-900 text-white' : 'bg-surface-low text-ink',
                  ].join(' ')}
                >
                  {boardResult(board.home)}
                </span>
                <span className="truncate text-right text-sm text-ink-900">
                  <TeamName team={away} />
                </span>
                <span
                  className={[
                    'rounded-sm px-2 py-0.5 font-mono text-sm font-bold tabular-nums',
                    awayWon ? 'bg-green-900 text-white' : 'bg-surface-low text-ink',
                  ].join(' ')}
                >
                  {boardResult(board.away)}
                </span>
              </div>
            )
          })}
          <div className="flex items-center justify-between py-2 text-sm font-bold text-ink-900">
            <span>Match</span>
            <span className="font-display tabular-nums">
              {formatScore(headline.home_score)} – {formatScore(headline.away_score)}
            </span>
          </div>
        </div>
      )}
    </SportPanel>
  )
}
