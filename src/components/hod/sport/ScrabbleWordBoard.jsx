import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { seatsToTotals } from '../../../../api/_lib/hodBoardGames.js'
import { TeamName } from '../HodPrimitives'
import { seatLabel } from './seats'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Scrabble is reps, not a scoreline. A level fields two players, each with their own word-game score, and the
 * level's total is their sum. The desk writes both the seats and the derived total, so this board and the table
 * cannot disagree about a 600-590.
 */
export default function ScrabbleWordBoard({ ctx }) {
  const { headline, home, away, segmentsFor, roster } = ctx
  if (!headline) {
    return (
      <SportPanel title="Word board" note="Score by rep">
        <MissingDetail>No fixture has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  // A scrabble match is one game by default; a multi-game match sums each game's seats.
  const games = segmentsFor(headline.id)
  const seats = games.flatMap((game) => game.seats ?? [])
  const hasSeats = seats.length > 0
  const totals = hasSeats ? seatsToTotals(seats, 'scrabble') : null
  const sides = [
    { side: 'home', team: home, total: totals?.home ?? headline.home_score },
    { side: 'away', team: away, total: totals?.away ?? headline.away_score },
  ]

  return (
    <SportPanel title="Word board" note={games.length > 1 ? `${games.length} games` : 'Rep score'}>
      {!hasSeats ? (
        <MissingDetail>
          The reps’ scores have not been entered. Only the level total is recorded.
        </MissingDetail>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sides.map(({ side, team, total }) => {
            const own = seats.filter((seat) => seat.side === side)
            return (
              <div key={side} className="rounded-lg border border-hairline bg-surface-low p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-ink-900">
                    <TeamName team={team} />
                  </span>
                  <span className="font-display text-2xl font-bold tabular-nums text-ink-900">{formatScore(total)}</span>
                </div>
                <ul className="mt-2 flex flex-col gap-1">
                  {own.map((seat) => (
                    <li key={`${seat.side}-${seat.rep}`} className="flex justify-between gap-2 text-sm text-ink">
                      <span className="truncate">{seatLabel(seat, roster)}</span>
                      <span className="font-mono tabular-nums text-ink-muted">{formatScore(seat.score)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </SportPanel>
  )
}
