import { Link } from 'react-router-dom'
import Button from './Button'

/**
 * A screen with nothing on it is a dead end unless it offers the next step. `action` is that step:
 * `{ label, onClick }` for an in-page action, or `{ label, to }` for a link. The button is the
 * existing small secondary one, so an empty state with an action still looks like the rest of the site.
 */
export default function EmptyState({ icon = 'inbox', title, description, action, className = '' }) {
  return (
    <div
      className={[
        'flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface-low px-6 py-16 text-center',
        className,
      ].join(' ')}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface text-brand shadow-md">
        <span className="material-symbols-outlined text-3xl" aria-hidden="true">{icon}</span>
      </span>
      <h3 className="text-lg font-bold text-ink-900">{title}</h3>
      {description && <p className="max-w-sm text-sm text-ink-muted">{description}</p>}
      {action?.label && (
        <div className="mt-1">
          {action.to ? (
            <Link to={action.to} className="no-underline">
              <Button variant="secondary" size="sm">{action.label}</Button>
            </Link>
          ) : (
            <Button variant="secondary" size="sm" onClick={action.onClick}>{action.label}</Button>
          )}
        </div>
      )}
    </div>
  )
}
