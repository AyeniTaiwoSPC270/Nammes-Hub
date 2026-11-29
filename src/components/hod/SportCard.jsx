import { Link } from 'react-router-dom'
import { presetSummary } from '../../../api/_lib/hodPresets.js'

const toneClass = {
  live: 'text-orange-600 font-semibold',
  done: 'text-success font-semibold',
  pending: 'text-ink-muted',
}

export default function SportCard({ sport, status }) {
  return (
    <Link
      to={`/hod-games/${sport.slug}`}
      className="group flex items-start gap-3 rounded-lg border border-hairline bg-surface p-4 no-underline shadow-md transition-shadow hover:shadow-lg"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-surface-low text-brand">
        <span className="material-symbols-outlined" aria-hidden="true">
          {sport.icon || 'trophy'}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-bold text-ink-900">{sport.name}</span>
        <span className={['mt-0.5 block text-sm', toneClass[status.tone] ?? toneClass.pending].join(' ')}>
          {status.label}
        </span>
        {/* In the sport's own vocabulary: "Best of 5", "5 boards a level", "Two legs". */}
        <span className="mt-0.5 block text-xs text-ink-muted">{presetSummary(sport.preset)}</span>
      </span>
      <span
        className="material-symbols-outlined text-lg text-hairline transition-colors group-hover:text-brand"
        aria-hidden="true"
      >
        chevron_right
      </span>
    </Link>
  )
}
