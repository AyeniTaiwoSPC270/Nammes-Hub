import { useState } from 'react'
import Button from '../ui/Button'
import TurnstileWidget, { useTurnstile } from '../TurnstileWidget'
import { subscribeToHodAlerts } from '../../data/hodFan'

/**
 * The email opt-in for HOD alerts. The vote and the prediction card are anonymous by design, so this is the
 * only place an address exists; both kinds of alert default to on and either can be turned off.
 */
export default function HodAlerts({ editionId }) {
  const captcha = useTurnstile()
  const [email, setEmail] = useState('')
  const [potm, setPotm] = useState(true)
  const [predictions, setPredictions] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  if (!editionId) return null

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!potm && !predictions) {
      setError('Choose at least one kind of alert.')
      return
    }
    setSaving(true)
    try {
      await subscribeToHodAlerts({ editionId, email, potm, predictions, token: captcha.token })
      setDone(true)
    } catch (submitError) {
      setError(submitError.message)
      captcha.reset()
    } finally {
      setSaving(false)
    }
  }

  if (done) {
    return (
      <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
        <h2 className="text-lg font-bold text-ink-900">You’re on the list</h2>
        <p className="mt-1 text-sm text-ink-muted">
          We’ll email {email.trim()}{' '}
          {potm && predictions
            ? 'when a ballot opens and when a prediction round is settled'
            : potm
              ? 'when a Player of the Match ballot opens'
              : 'when a prediction round is settled'}
          . Every alert carries a link that turns them off.
        </p>
      </section>
    )
  }

  return (
    <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
      <h2 className="text-lg font-bold text-ink-900">Get an email when there is something to do</h2>
      <p className="mt-1 text-sm text-ink-muted">
        The vote and the predictions need no account, so there is nothing to notify. Leave an address here and
        we will email you instead.
      </p>

      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
          Email address
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="min-h-11 rounded-md border border-hairline bg-surface px-3 text-base font-normal normal-case tracking-normal text-ink"
          />
        </label>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={potm}
              onChange={(event) => setPotm(event.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
            A Player of the Match ballot opens
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={predictions}
              onChange={(event) => setPredictions(event.target.checked)}
              className="h-4 w-4 accent-orange-500"
            />
            A prediction round is settled
          </label>
        </div>

        {captcha.enabled && <TurnstileWidget onToken={captcha.setToken} resetKey={captcha.resetKey} />}

        {error && <p className="text-sm text-danger">{error}</p>}

        <div>
          <Button type="submit" size="sm" loading={saving}>
            Email me
          </Button>
        </div>
      </form>
    </section>
  )
}
