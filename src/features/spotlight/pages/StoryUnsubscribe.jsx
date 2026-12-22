import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { unsubscribeStory } from '../../../data/storyCommunity'

// The token is the whole credential, so it is shape-checked before a round trip.
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const MESSAGES = {
  working: 'Turning the alerts off…',
  done: 'Done. You will not get these emails again. You can follow again from the page at any time.',
  bad: 'This link is not one we recognise. It may already have been used. Nothing has been changed.',
  error: 'We could not change your alerts just now. Reload the page to try again.',
}

export default function StoryUnsubscribe() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [state, setState] = useState('working')

  useEffect(() => {
    if (!TOKEN.test(token)) {
      setState('bad')
      return undefined
    }
    let alive = true
    unsubscribeStory(token)
      .then((ok) => alive && setState(ok ? 'done' : 'bad'))
      .catch(() => alive && setState('error'))
    return () => {
      alive = false
    }
  }, [token])

  return (
    <div className="mx-auto max-w-[640px] px-5 py-16 sm:px-6">
      <h1 className="text-3xl font-bold text-ink-900">Email alerts</h1>
      <p className="mt-4 text-ink-muted" role="status">{MESSAGES[state]}</p>
      <Link to="/" className="mt-4 inline-block text-sm font-semibold text-brand-orange hover:underline">Back to the Hub</Link>
    </div>
  )
}
