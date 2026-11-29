import { Link } from 'react-router-dom'

const statusTones = {
  live: 'bg-orange-100 text-orange-600',
  final: 'bg-surface-low text-ink-muted',
  scheduled: 'bg-surface-low text-ink-muted',
}

export function StatusPill({ status }) {
  const key = status === 'live' ? 'live' : status === 'final' ? 'final' : 'scheduled'
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs font-medium uppercase tracking-[.03em]',
        statusTones[key],
      ].join(' ')}
    >
      {key === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-orange-500" aria-hidden="true" />}
      {key === 'live' ? 'Live' : key === 'final' ? 'Final' : 'Scheduled'}
    </span>
  )
}

export function SectionHeading({ title, note, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-2xl font-bold text-ink-900 sm:text-3xl">{title}</h2>
        {note && <p className="mt-1 text-sm text-ink-muted">{note}</p>}
      </div>
      {action}
    </div>
  )
}

export function Eyebrow({ children, tone = 'orange' }) {
  return (
    <div
      className={[
        'text-xs font-bold uppercase tracking-[.06em]',
        tone === 'white' ? 'text-white/70' : 'text-orange-600',
      ].join(' ')}
    >
      {children}
    </div>
  )
}

export function TeamName({ team, fallback = 'TBD', className = '' }) {
  if (!team) {
    return <span className={['text-ink-muted', className].join(' ')}>{fallback}</span>
  }
  return (
    <span className={className}>
      {team.name || `${team.level} Level`}
      {team.entry === 'knockout' && (
        <span className="ml-1.5 align-middle font-mono text-[10px] uppercase tracking-[.04em] text-ink-muted">
          seed
        </span>
      )}
    </span>
  )
}

export function BackLink({ to, children }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 text-sm font-semibold text-brand no-underline hover:text-brand-orange"
    >
      <span className="material-symbols-outlined text-base" aria-hidden="true">
        arrow_back
      </span>
      {children}
    </Link>
  )
}

/** A level's colour never encodes its standing: the level number already does. Flat, one style. */
export function ScoreCell({ children, className = '' }) {
  return (
    <span className={['font-display text-xl font-bold tabular-nums text-ink-900', className].join(' ')}>
      {children}
    </span>
  )
}
