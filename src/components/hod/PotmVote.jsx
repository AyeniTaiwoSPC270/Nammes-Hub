import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button'
import TurnstileWidget, { useTurnstile } from '../TurnstileWidget'
import { formatScore } from '../../../api/_lib/hodPresets.js'
import { submitHodVote } from '../../data/hodFan'
import { stageLabel } from '../../lib/hodView'
import { formatKickoff } from '../../lib/hodTime'

const votedKey = (matchId) => `nammes-hod-voted:${matchId}`

function readVoted(matchId) {
  try {
    return window.localStorage.getItem(votedKey(matchId)) === '1'
  } catch {
    return false
  }
}

function rememberVote(matchId) {
  try {
    window.localStorage.setItem(votedKey(matchId), '1')
  } catch {
    // Storage blocked: the server still refuses a second vote, this only skips a red message.
  }
}

function Scoreline({ match }) {
  const played = match.home_score != null && match.away_score != null
  return played ? `${formatScore(match.home_score)} – ${formatScore(match.away_score)}` : 'v'
}

function Result({ tally, nominees, live = false }) {
  const rows = tally.length > 0 ? tally : nominees.map((row) => ({ nominee_id: row.id, display_name: row.display_name, votes: 0 }))
  const top = Math.max(1, ...rows.map((row) => Number(row.votes)))
  const winner = rows[0]

  return (
    <div className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.06em] text-orange-600">
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          military_tech
        </span>
        Player of the Match
      </div>
      {live && (
        <p className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-[.06em] text-ink-muted">
          Live count · voting still open
        </p>
      )}
      {winner ? (
        <>
          <p className="mt-2 text-2xl font-bold text-ink-900">{winner.display_name}</p>
          <p className="mt-1 text-sm text-ink-muted">
            {winner.votes} {Number(winner.votes) === 1 ? 'vote' : 'votes'} from the fans
            {live ? ' so far' : ''}
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">No votes were cast for this match.</p>
      )}

      {rows.length > 1 && (
        <ul className="mt-5 flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.nominee_id ?? row.display_name} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold text-ink-900">{row.display_name}</span>
                <span className="font-mono text-xs text-ink-muted">{row.votes}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-surface-low" aria-hidden="true">
                <div
                  className="h-1.5 rounded-full bg-orange-500"
                  style={{ width: `${Math.round((Number(row.votes) / top) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * One ballot. The closed states come first, in the order a reader meets them: no ballot at all, a
 * ballot that closed, a ballot already revealed, a vote already cast on this device. A disabled form
 * with no sentence is the thing this avoids.
 */
export default function PotmVote({ page }) {
  const { match, sport, home, away, ballot, nominees, tally } = page
  const captcha = useTurnstile()
  const [choice, setChoice] = useState('')
  const [writeIn, setWriteIn] = useState('')
  const [voted, setVoted] = useState(() => readVoted(match.id))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const revealed = Boolean(ballot?.revealed_at)
  const live = Boolean(ballot?.live_tally) && !revealed
  const closed = !ballot || revealed || (ballot.closes_at && new Date(ballot.closes_at) <= new Date())
  const homeName = home?.name || (home ? `${home.level} Level` : 'TBD')
  const awayName = away?.name || (away ? `${away.level} Level` : 'TBD')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!choice) {
      setError('Choose a player, or write in a name.')
      return
    }
    const isWriteIn = choice === 'other'
    if (isWriteIn && !writeIn.trim()) {
      setError('Write in a player’s name.')
      return
    }
    setSaving(true)
    try {
      await submitHodVote({
        matchId: match.id,
        nomineeId: isWriteIn ? null : choice,
        writeIn: isWriteIn ? writeIn : null,
        token: captcha.token,
      })
      rememberVote(match.id)
      setVoted(true)
    } catch (submitError) {
      setError(submitError.message)
      // A refusal is often "already voted" from another tab; re-reading is harmless either way.
      captcha.reset()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
        <div className="text-xs font-bold uppercase tracking-[.06em] text-orange-600">
          {sport?.name ? `${sport.name} · ` : ''}
          {stageLabel(match.stage, match.slot)}
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <span className="min-w-0 text-right text-base font-bold text-ink-900 sm:text-lg">{homeName}</span>
          <span className="whitespace-nowrap rounded-md bg-surface-low px-3 py-1 font-display text-2xl font-bold tabular-nums text-ink-900">
            <Scoreline match={match} />
          </span>
          <span className="min-w-0 text-base font-bold text-ink-900 sm:text-lg">{awayName}</span>
        </div>
        <p className="mt-3 text-xs text-ink-muted">
          {formatKickoff(match.starts_at)}
          {match.venue ? ` · ${match.venue}` : ''}
        </p>
      </header>

      {/* The ballot decides before the reveal; this only appears when the organiser switched the count on. */}
      {live && <Result tally={tally} nominees={nominees} live />}

      {revealed ? (
        <Result tally={tally} nominees={nominees} />
      ) : closed ? (
        <div className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
          {ballot
            ? live
              ? 'Voting has closed for this match. That count is final; the winner is confirmed with the reveal.'
              : 'Voting has closed for this match. The result appears here once it is revealed.'
            : 'Voting has not opened for this match yet.'}
        </div>
      ) : voted ? (
        <div className="rounded-lg border border-hairline bg-surface p-5 text-sm text-ink-muted shadow-md">
          <p className="font-semibold text-ink-900">You have already voted on this match.</p>
          <p className="mt-1">
            One vote per device.{' '}
            {live
              ? 'The count above is live while the ballot stays open.'
              : 'The result appears here when the organisers reveal it.'}
          </p>
        </div>
      ) : nominees.length === 0 ? (
        <div className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
          No players have been shortlisted for this match yet.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <h2 className="text-lg font-bold text-ink-900">Who was the player of the match?</h2>
          <p className="mt-1 text-sm text-ink-muted">Pick one name, or write in someone who is not on the list.</p>

          <div role="radiogroup" aria-label="Player of the Match" className="mt-4 flex flex-col gap-2">
            {nominees.map((nominee) => {
              const active = choice === nominee.id
              return (
                <label
                  key={nominee.id}
                  className={[
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 text-sm',
                    active ? 'border-orange-500 bg-orange-100 text-ink-900' : 'border-hairline bg-surface text-ink',
                  ].join(' ')}
                >
                  <input
                    type="radio"
                    name="potm"
                    value={nominee.id}
                    checked={active}
                    onChange={() => setChoice(nominee.id)}
                    className="h-4 w-4 accent-orange-500"
                  />
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold">{nominee.display_name}</span>
                    {nominee.player?.jersey_no != null && (
                      <span className="font-mono text-xs text-ink-muted">#{nominee.player.jersey_no}</span>
                    )}
                    {nominee.team && <span className="text-xs text-ink-muted">{nominee.team.level} Level</span>}
                    {nominee.player?.is_captain && (
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[.05em] text-orange-600">
                        captain
                      </span>
                    )}
                  </span>
                </label>
              )
            })}

            <label
              className={[
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 text-sm',
                choice === 'other' ? 'border-orange-500 bg-orange-100 text-ink-900' : 'border-hairline bg-surface text-ink',
              ].join(' ')}
            >
              <input
                type="radio"
                name="potm"
                value="other"
                checked={choice === 'other'}
                onChange={() => setChoice('other')}
                className="h-4 w-4 accent-orange-500"
              />
              <span className="font-semibold">Other</span>
              <input
                type="text"
                value={writeIn}
                maxLength={40}
                placeholder="Player’s name"
                aria-label="Other player’s name"
                onFocus={() => setChoice('other')}
                onChange={(event) => {
                  setChoice('other')
                  setWriteIn(event.target.value)
                }}
                className="ml-auto w-full max-w-[220px] rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              />
            </label>
          </div>

          {captcha.enabled && (
            <div className="mt-4">
              <TurnstileWidget onToken={captcha.setToken} resetKey={captcha.resetKey} />
            </div>
          )}

          {error && <p className="mt-3 text-sm text-danger">{error}</p>}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" loading={saving}>
              Submit vote
            </Button>
            <span className="text-xs text-ink-muted">
              One vote per device. No account, no name attached to your choice.
            </span>
          </div>
        </form>
      )}

      <p className="text-xs text-ink-muted">
        <Link to="/hod-games" className="font-semibold text-brand no-underline hover:text-brand-orange">
          Back to HOD Games
        </Link>
      </p>
    </div>
  )
}
