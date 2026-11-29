import { Link } from 'react-router-dom'
import { StatusPill, TeamName } from './HodPrimitives'
import { formatKickoff } from '../../lib/hodTime'

/**
 * One fixture. Used by the live strip and the sport page's fixture list so a score reads the same in
 * both places — the alternative, two renderers, is how a live strip and a result list drift apart.
 */
export default function MatchRow({ match, home, away, stageText, share, potm, predictTo }) {
  const played = match.home_score != null && match.away_score != null
  const pens =
    match.home_pens != null && match.away_pens != null
      ? `Penalties ${match.home_pens}–${match.away_pens}`
      : null

  return (
    <article
      className={[
        'rounded-lg border bg-surface p-4 shadow-sm',
        match.status === 'live' ? 'border-orange-500' : 'border-hairline',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">{stageText}</span>
        <StatusPill status={match.status} />
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="min-w-0 text-right text-sm font-semibold text-ink-900 sm:text-base">
          <TeamName team={home} className="block truncate" />
        </div>
        <div className="whitespace-nowrap rounded-md bg-surface-low px-3 py-1 font-display text-xl font-bold tabular-nums text-ink-900">
          {played ? `${match.home_score} – ${match.away_score}` : 'v'}
        </div>
        <div className="min-w-0 text-sm font-semibold text-ink-900 sm:text-base">
          <TeamName team={away} className="block truncate" />
        </div>
      </div>

      {potm && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          <span className="material-symbols-outlined text-base text-orange-600" aria-hidden="true">
            military_tech
          </span>
          POTM · {potm}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <span>
          {formatKickoff(match.starts_at)}
          {match.venue ? ` · ${match.venue}` : ''}
        </span>
        <span className="flex flex-wrap items-center gap-3">
          {pens && <span className="font-medium text-ink">{pens}</span>}
          {match.photo_url && (
            <a
              href={match.photo_url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 font-semibold text-brand no-underline hover:text-brand-orange"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                photo_library
              </span>
              Photos
            </a>
          )}
          {predictTo && (
            <Link
              to={predictTo}
              className="inline-flex items-center gap-1 font-semibold text-brand no-underline hover:text-brand-orange"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                how_to_vote
              </span>
              Predict
            </Link>
          )}
          {share}
        </span>
      </div>
    </article>
  )
}
