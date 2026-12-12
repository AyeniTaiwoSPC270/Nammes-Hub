import { useEffect, useRef } from 'react'
import { useToast } from '../lib/ToastContext'
import { forceFreshLoad, getBaselineEntry, getLatestDeployEntry, onUpdateAvailable } from '../lib/appUpdate'

// A deploy can land at any moment and the tab is not told about it. A minute is short enough that the
// prompt arrives while somebody is still on the page, and one small index.html fetch a minute is not
// worth a smarter trigger.
const CHECK_INTERVAL = 60 * 1000

export default function AppUpdateNotifier() {
  const toast = useToast()
  // The entry bundle the reader has already been told about, not a boolean: a second deploy twenty
  // minutes later is a second toast, and the first one being dismissed must not silence the tab for
  // the rest of the session.
  const announcedRef = useRef(null)

  useEffect(() => {
    const baseline = getBaselineEntry()
    if (!baseline) return undefined

    async function checkForUpdate() {
      if (document.visibilityState !== 'visible') return
      const latest = await getLatestDeployEntry()
      // `latest === baseline` is the build this tab is running, so there is nothing to offer.
      if (!latest || latest === baseline || latest === announcedRef.current) return
      announcedRef.current = latest
      toast.info('A new version of NAMMES Hub is available.', {
        sticky: true,
        actionLabel: 'Refresh',
        // The precached shell would answer a plain reload with this same build, so the button has to
        // drop it first -- otherwise pressing Refresh looks like it did nothing.
        onAction: () => forceFreshLoad(),
      })
    }

    // A preload failure in main.jsx already knows a deploy has landed; it does not know which entry,
    // so this reads it rather than announcing blind.
    const unsubscribe = onUpdateAvailable(checkForUpdate)

    const interval = setInterval(checkForUpdate, CHECK_INTERVAL)
    document.addEventListener('visibilitychange', checkForUpdate)
    checkForUpdate()

    return () => {
      unsubscribe()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', checkForUpdate)
    }
  }, [toast])

  return null
}
