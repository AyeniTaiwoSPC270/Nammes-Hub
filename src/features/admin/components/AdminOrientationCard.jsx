import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { dismissOrientation, isOrientationDismissed, orientationSteps } from '../lib/adminOrientation'

// Shown once per browser on /admin. It is a nudge toward the Admin Guide, not a tour: six lines, each with one place
// to go. Dismissing it is remembered in localStorage, so there is no database state to keep in step.
export default function AdminOrientationCard({ isOwner }) {
  const [dismissed, setDismissed] = useState(() => isOrientationDismissed())
  if (dismissed) return null

  function close() {
    dismissOrientation()
    setDismissed(true)
  }

  return (
    <section
      aria-labelledby="admin-orientation-title"
      className="mt-8 rounded-lg border border-hairline bg-surface p-5 shadow-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="admin-orientation-title" className="text-lg font-bold text-ink-900">First time here?</h2>
          <p className="mt-1 text-sm text-ink-muted">Six things to do before you change anything real.</p>
        </div>
        <Button variant="secondary" onClick={close}>Got it, hide this</Button>
      </div>
      <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm text-ink-900">
        {orientationSteps({ isOwner }).map((step) => (
          <li key={step.id}>
            {step.text}
            {step.href && (
              <>
                {' '}
                {step.external ? (
                  <a className="font-semibold text-orange-600 underline" href={step.href} target="_blank" rel="noreferrer">
                    Open
                  </a>
                ) : (
                  <Link className="font-semibold text-orange-600 underline" to={step.href}>
                    Open
                  </Link>
                )}
              </>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
