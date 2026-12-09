import { Link } from 'react-router-dom'
import Button from './Button'

/**
 * `onRetry` stays the primary recovery for a failed read. `action` adds a second, non-error next step
 * (`{ label, onClick }` or `{ label, to }`), and `detail` keeps the raw message available for the
 * person reporting the problem without putting it in the reader's face.
 */
export default function ErrorState({
  message = 'Something went wrong. Please try again.',
  onRetry,
  action,
  detail,
  className = '',
}) {
  return (
    <div
      role="alert"
      className={[
        'flex flex-col items-center gap-3 rounded-lg border border-hairline bg-surface-low px-6 py-16 text-center',
        className,
      ].join(' ')}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface text-danger shadow-md">
        <span className="material-symbols-outlined text-3xl" aria-hidden="true">error_outline</span>
      </span>
      <h3 className="text-lg font-bold text-ink-900">Couldn&rsquo;t load this</h3>
      <p className="max-w-sm text-sm text-ink-muted">{message}</p>
      {detail && (
        <details className="w-full max-w-sm text-left">
          <summary className="cursor-pointer text-xs font-semibold text-ink-muted">Technical details</summary>
          <p className="mt-1 break-words rounded-sm bg-surface px-3 py-2 text-xs text-ink-muted">{detail}</p>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <Button variant="destructive" size="sm" className="mt-1" onClick={onRetry}>
            Try again
          </Button>
        )}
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
    </div>
  )
}
