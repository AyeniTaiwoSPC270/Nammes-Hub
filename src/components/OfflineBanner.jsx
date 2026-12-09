import { useEffect, useState } from 'react'

// Deliberately event-driven rather than probe-driven: useOnlineStatus already probes on the screens
// that cannot work offline, and a second poller in the shell would double the requests for a banner
// whose only job is to explain a failure the reader has already run into.
function isDown() {
  return typeof navigator !== 'undefined' && !navigator.onLine
}

export default function OfflineBanner() {
  const [offline, setOffline] = useState(isDown)

  useEffect(() => {
    const onOnline = () => setOffline(false)
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  if (!offline) return null

  return (
    <div role="status" className="border-b border-hairline bg-surface-low px-4 py-2 text-center text-sm font-semibold text-ink">
      You&rsquo;re offline — reading is fine, saving needs network.
    </div>
  )
}
