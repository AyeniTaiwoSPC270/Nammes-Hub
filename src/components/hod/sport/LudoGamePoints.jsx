import { rankPoints, seatOrder } from '../../../../api/_lib/hodBoardGames.js'
import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { placeLabel, seatLabel } from './seats'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Ludo is a finishing order. Four people at one table finish 1st to 4th, worth 4/3/2/1, and each level's game
 * total is its reps' points added together. A level "wins" a game on points, which is why the order is shown as
 * four seats and not as a 4-3 scoreline.
 */
export default function LudoGamePoints({ ctx }) {
  const { headline, gamesFor, roster, teamsById } = ctx
  if (!headline) {
    return (
      <SportPanel title="Games" note="Order of finish">
        <MissingDetail>No fixture has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const games = gamesFor(headline)
  return (
    <SportPanel title="Games" note={games.length === 0 ? 'No games recorded' : `${games.length} games`}>
      {games.length === 0 ? (
        <MissingDetail>The finishing order has not been entered. Each level still has its points total.</MissingDetail>
      ) : (
        <div className="flex flex-col gap-4">
          {games.map((game) => {
            const seats = seatOrder(game.seats ?? [])
            return (
              <div key={game.segment_no} className="rounded-lg border border-hairline p-3">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
                    Game {game.segment_no}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-ink-900">
                    {formatScore(game.home)}–{formatScore(game.away)}
                  </span>
                </div>
                <ol className="flex flex-col gap-1">
                  {seats.map((seat) => {
                    const team = teamsById.get(
                      seat.side === 'home' ? headline.home_team_id : headline.away_team_id,
                    )
                    return (
                      <li
                        key={`${seat.side}-${seat.rep}`}
                        className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 text-sm"
                      >
                        <span className="w-8 font-mono text-xs font-bold text-orange-600">{placeLabel(seat.place)}</span>
                        <span className="truncate text-ink-900">{seatLabel(seat, roster)}</span>
                        <span className="truncate text-xs text-ink-muted">
                          <TeamName team={team} />
                        </span>
                        <span className="font-mono text-xs tabular-nums text-ink-muted">+{rankPoints(seat.place)}</span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            )
          })}
        </div>
      )}
    </SportPanel>
  )
}
