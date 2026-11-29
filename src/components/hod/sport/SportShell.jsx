import { Link } from 'react-router-dom'
import { BackLink } from '../HodPrimitives'
import { teamLabel } from '../../../../api/_lib/hodStandings.js'

/**
 * The one part every sport page shares: who this is, how far along it is, and who won. Everything under it is
 * the sport's own body — a football matchday, a chess board grid, a ludo finishing order — because a page whose
 * layout is football's layout is a page where nine sports read as football with different column names.
 */
export default function SportShell({
  sport,
  formatLine,
  status,
  fanEnabled,
  results,
  winner,
  isPlacing,
  isLeague,
  children,
}) {
  return (
    <div className="mx-auto max-w-[1080px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">All sports</BackLink>

      <header className="mt-4 flex flex-wrap items-start gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-green-900 text-white">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">
            {sport.icon || 'trophy'}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold text-ink-900 sm:text-4xl">{sport.name}</h1>
          <p className="mt-1 text-sm text-ink-muted">{formatLine}</p>
          <p
            className={[
              'mt-1 text-sm font-semibold',
              status.tone === 'live' ? 'text-orange-600' : status.tone === 'done' ? 'text-success' : 'text-ink-muted',
            ].join(' ')}
          >
            {status.label}
          </p>
          {fanEnabled && (
            <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold">
              <Link to="/hod-games/predict" className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  how_to_vote
                </span>
                Predict
              </Link>
              <Link
                to="/hod-games/leaderboard"
                className="inline-flex items-center gap-1 text-brand no-underline hover:text-brand-orange"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  workspace_premium
                </span>
                Leaderboard
              </Link>
            </div>
          )}
        </div>
      </header>

      {results?.complete && winner && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg bg-green-900 px-5 py-4 text-white">
          <span className="material-symbols-outlined text-orange-500" aria-hidden="true">
            trophy
          </span>
          <span className="text-lg font-bold">
            {isPlacing ? 'First place' : isLeague ? 'League winner' : 'Champions'}: {teamLabel(winner)}
          </span>
        </div>
      )}

      {children}
    </div>
  )
}

/** A titled card, so ten scoreboards do not each invent their own border and heading. */
export function SportPanel({ title, note, children, className = '' }) {
  return (
    <section className={['rounded-lg border border-hairline bg-surface p-5 shadow-md', className].join(' ')}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-ink-900">{title}</h2>
        {note && <span className="text-xs text-ink-muted">{note}</span>}
      </div>
      {children}
    </section>
  )
}

/** A match's detail sheet has not been filled in yet. Every scoreboard says so rather than drawing zeroes. */
export function MissingDetail({ children }) {
  return (
    <p className="rounded-lg border border-hairline bg-surface-low px-4 py-6 text-sm text-ink-muted">{children}</p>
  )
}
