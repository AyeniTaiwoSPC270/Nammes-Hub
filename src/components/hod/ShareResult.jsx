import { useState } from 'react'
import { matchWinner, teamLabel } from '../../../api/_lib/hodStandings.js'
import { formatKickoff } from '../../lib/hodTime'
import { shareResultCard } from '../../lib/hodResultCard'

/**
 * "Share" on a decided match. The card is drawn locally (src/lib/hodResultCard.js); this component
 * only turns the row into the card's text and reports whether the sheet shared or the file downloaded.
 */
export default function ShareResult({ edition, sport, match, home, away }) {
  const [state, setState] = useState('idle')

  async function handleShare() {
    const winnerSide = matchWinner(match)
    const winner = winnerSide === 'home' ? home : winnerSide === 'away' ? away : null
    const pens =
      match.home_pens != null && match.away_pens != null
        ? `Penalties ${match.home_pens}–${match.away_pens}`
        : null

    try {
      const result = await shareResultCard(
        {
          editionName: edition?.name,
          sportName: sport?.name,
          stage: match.stage === 'third' ? 'Third-place match' : match.stage === 'final' ? 'Final' : '',
          dateLabel: formatKickoff(match.starts_at),
          homeLabel: teamLabel(home),
          awayLabel: teamLabel(away),
          homeScore: match.home_score,
          awayScore: match.away_score,
          pens,
          championLabel: match.stage === 'final' && winner ? `${teamLabel(winner)} — champions` : null,
        },
        { filename: `hod-${sport?.slug ?? 'result'}-${match.stage}.png` },
      )
      setState(result)
    } catch (error) {
      // A cancelled native share rejects with AbortError. That is not a failure worth a toast.
      if (error?.name !== 'AbortError') setState('failed')
    }
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className="inline-flex min-h-9 items-center gap-1 rounded-sm px-1 text-xs font-semibold text-brand transition-colors hover:text-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span className="material-symbols-outlined text-base" aria-hidden="true">
        share
      </span>
      {state === 'shared' ? 'Shared' : state === 'downloaded' ? 'Saved' : state === 'failed' ? 'Try again' : 'Share'}
    </button>
  )
}
