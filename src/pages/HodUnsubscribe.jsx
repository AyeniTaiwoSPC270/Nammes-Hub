import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ErrorState from '../components/ui/ErrorState'
import { unsubscribeFromHodAlerts } from '../data/hodFan'
import { Eyebrow } from '../components/hod/HodPrimitives'

// The token is the whole credential, so it is shape-checked before a round trip. A junk token is a bad link,
// not an error to retry.
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function HodUnsubscribe() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState('working')

  useEffect(() => {
    if (!TOKEN.test(token)) {
      setState('bad')
      return
    }
    let alive = true
    unsubscribeFromHodAlerts(token)
      .then((ok) => alive && setState(ok ? 'done' : 'bad'))
      .catch(() => alive && setState('error'))
    return () => {
      alive = false
    }
  }, [token])

  return (
    <div className="mx-auto max-w-[640px] px-5 py-16 sm:px-6">
      <Eyebrow>HOD Games</Eyebrow>
      <h1 className="mt-1 text-3xl font-bold text-ink-900">Email alerts</h1>

      {state === 'working' && <p className="mt-4 text-sm text-ink-muted">Turning the alerts off…</p>}

      {state === 'done' && (
        <div className="mt-4 rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <p className="text-sm text-ink-900">
            Done — no more HOD Games emails will be sent to that address. You can turn them back on from the
            HOD Games hub at any time.
          </p>
          <Link to="/hod-games" className="mt-3 inline-block text-sm font-semibold text-brand no-underline hover:underline">
            Back to HOD Games
          </Link>
        </div>
      )}

      {state === 'bad' && (
        <div className="mt-4 rounded-lg border border-hairline bg-surface-low p-5">
          <p className="text-sm text-ink-muted">
            This link is not one we recognise. It may already have been used, or the address may have been
            changed. Nothing has been changed.
          </p>
          <Link to="/hod-games" className="mt-3 inline-block text-sm font-semibold text-brand no-underline hover:underline">
            Back to HOD Games
          </Link>
        </div>
      )}

      {state === 'error' && (
        <div className="mt-4">
          <ErrorState
            message="We could not change your alerts just now."
            onRetry={() => window.location.reload()}
          />
        </div>
      )}
    </div>
  )
}
