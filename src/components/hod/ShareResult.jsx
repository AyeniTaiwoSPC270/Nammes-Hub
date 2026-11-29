import { useState } from 'react'
import { formatScore } from '../../../api/_lib/hodPresets.js'
import { matchWinner, teamLabel } from '../../../api/_lib/hodStandings.js'
import { formatKickoff } from '../../lib/hodTime'
import { shareResultCard } from '../../lib/hodResultCard'

/**
 * "Share" on a decided match. The card is drawn locally (src/lib/hodResultCard.js); this component only turns
 * the row into the card's text and reports whether the sheet shared or the file downloaded.
 *
 * The match-centre URL goes with every share. A result card without a link is a screenshot; with one it is an
 * invitation to the page that has the lineups, the scoring timeline and the vote.
 */
export default function ShareResult({ edition, sport, match, home, away, label = 'Share' }) {
  const [state, setState] = useState('idle')

  async function handleShare() {
    const winnerSide = matchWinner(match)
    const winner = winnerSide === 'home' ? home : winnerSide === 'away' ? away : null
    const pens =
      match.home_pens != null && match.away_pens != null
        ? `Penalties ${match.home_pens}–${match.away_pens}`
        : null
    // The share points at the preview route, not the page: WhatsApp reads the tags from a server, and a
    // plain app URL renders the same generic card for every result. A person who taps it is redirected to
    // the match page by the same handler, so the copy carries the readable link and the crawler gets the
    // score.
    const pageUrl =
      typeof window === 'undefined' ? null : `${window.location.origin}/r/hod/${match.id}`
    const summary = playedLine(match, home, away)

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
        {
          filename: `hod-${sport?.slug ?? 'result'}-${match.stage}.png`,
          url: pageUrl,
          text: [eventName(sport, edition), summary].filter(Boolean).join(' · '),
        },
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
      {state === 'shared' ? 'Shared' : state === 'downloaded' ? 'Saved' : state === 'failed' ? 'Try again' : label}
    </button>
  )
}

function playedLine(match, home, away) {
  if (match.home_score == null || match.away_score == null) return ''
  return `${teamLabel(home)} ${formatScore(match.home_score)}–${formatScore(match.away_score)} ${teamLabel(away)}`
}

function eventName(sport, edition) {
  return [edition?.name, sport?.name].filter(Boolean).join(' · ')
}
