import { statusMeta } from '../../lib/merchStatus'

export default function MerchStatusBadge({ status, className = '' }) {
  const meta = statusMeta(status)
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
        meta.badge,
        className,
      ].join(' ')}
    >
      <span className="material-symbols-outlined text-sm" aria-hidden="true">
        {meta.icon}
      </span>
      {meta.label}
    </span>
  )
}
