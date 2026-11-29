import { Link } from 'react-router-dom'
import { StatusPill, TeamName } from './HodPrimitives'
import { formatScore, startLabel } from '../../../api/_lib/hodPresets.js'
import { formatKickoff } from '../../lib/hodTime'
import { useScoreFlash } from '../../lib/useScoreFlash'

// What a new score is called in this sport. A chess board is not a goal, and a row that says so is a row
// that tells the visitor this page was written for football.
const FLASH_TAGS = {
  football: { icon: 'sports_soccer', label: 'Goal' },
  fifa: { icon: 'sports_soccer', label: 'Goal' },
  efootball: { icon: 'sports_soccer', label: 'Goal' },
  basketball: { icon: 'sports_basketball', label: 'Basket' },
  volleyball: { icon: 'sports_volleyball', label: 'Point' },
  chess: { icon: 'strategy', label: 'Board' },
  scrabble: { icon: 'spellcheck', label: 'Word' },
  ludo: { icon: 'casino', label: 'Roll' },
  cod: { icon: 'military_tech', label: 'Map' },
  athletics: { icon: 'directions_run', label: 'Mark' },
}

function ScoreTag({ sport }) {
  const tag = FLASH_TAGS[sport?.preset] ?? FLASH_TAGS.football
  return (
    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[.08em] text-orange-600">
      <span className="material-symbols-outlined text-xs" aria-hidden="true">
        {tag.icon}
      </span>
      {tag.label}
    </span>
  )
}

/**
 * One fixture. Used by the live strip, the sport page's fixture list and the prediction board so a score reads
 * the same everywhere — the alternative, three renderers, is how a live strip and a result list drift apart.
 *
 * `matchTo` makes the scoreline itself the link to the match centre. The row's other links (photos, vote, share)
 * live below it rather than inside, because an anchor inside an anchor is not a link every browser can follow.
 */
export default function MatchRow({
  match,
  home,
  away,
  sport,
  stageText,
  share,
  potm,
  predictTo,
  voteTo,
  matchTo,
  clockLabel,
}) {
  const played = match.home_score != null && match.away_score != null
  const pens =
    match.home_pens != null && match.away_pens != null
      ? `Penalties ${match.home_pens}–${match.away_pens}`
      : null
  const flash = useScoreFlash(match)

  const scoreline = (
    <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <div className="min-w-0 text-right text-sm font-semibold text-ink-900 sm:text-base">
        <TeamName team={home} className="block truncate" />
        {flash === 'home' && <ScoreTag sport={sport} />}
      </div>
      <div
        className={[
          'whitespace-nowrap rounded-md bg-surface-low px-3 py-1 font-display text-xl font-bold tabular-nums text-ink-900',
          flash ? 'hod-score-pop' : '',
        ].join(' ')}
      >
        {played ? `${formatScore(match.home_score)} – ${formatScore(match.away_score)}` : 'v'}
      </div>
      <div className="min-w-0 text-sm font-semibold text-ink-900 sm:text-base">
        <TeamName team={away} className="block truncate" />
        {flash === 'away' && <ScoreTag sport={sport} />}
      </div>
    </div>
  )

  return (
    <article
      className={[
        'rounded-lg border bg-surface p-4 shadow-sm',
        match.status === 'live' ? 'border-orange-500' : 'border-hairline',
        flash ? 'hod-flash' : '',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">{stageText}</span>
        <span className="flex items-center gap-2">
          {clockLabel && match.status === 'live' && (
            <span className="font-mono text-xs font-semibold tabular-nums text-ink-muted">{clockLabel}</span>
          )}
          <StatusPill status={match.status} />
        </span>
      </div>

      {matchTo ? (
        <Link
          to={matchTo}
          aria-label="Open the match centre"
          className="block rounded-md no-underline hover:bg-surface-low focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {scoreline}
        </Link>
      ) : (
        scoreline
      )}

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
          {formatKickoff(match.starts_at, startLabel(sport?.preset))}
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
          {voteTo && (
            <Link
              to={voteTo}
              className="inline-flex items-center gap-1 font-semibold text-brand no-underline hover:text-brand-orange"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                how_to_vote
              </span>
              Vote POTM
            </Link>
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
          {matchTo && (
            <Link
              to={matchTo}
              className="inline-flex items-center gap-1 font-semibold text-brand no-underline hover:text-brand-orange"
            >
              Match centre
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                chevron_right
              </span>
            </Link>
          )}
        </span>
      </div>
    </article>
  )
}
