import { useEffect, useRef } from 'react'
import { useToast } from '../lib/ToastContext'
import { shouldDeferReload } from '../lib/swUpdate'
import { forceFreshLoad } from '../lib/appUpdate'

// How often an open tab asks the browser whether a new worker has been published. The tab can sit
// there for hours, and the worker is only looked for on navigation without this.
const UPDATE_CHECK_MS = 60 * 1000

/**
 * Registers the service worker and offers the new version as a toast.
 *
 * In a component rather than main.jsx because the prompt is a toast, and the toast lives in this
 * tree. The import is dynamic and production-only: the virtual module exists in a build, not in the
 * dev server, and a failed registration must never be a page error.
 *
 * AppUpdateNotifier already polls for a new deploy; this covers the other half -- the service worker
 * holding an older precache. Neither one forces a reload, and both are held back on a live game.
 */
export default function ServiceWorkerUpdater() {
  const toast = useToast()
  // Registering twice is harmless to the browser but not to this prompt: every registerSW() call
  // reports the waiting worker as "needs refresh" again, so a re-run of the effect would stack
  // duplicate sticky toasts. One registration and one prompt per page load, whatever React does.
  const registeredRef = useRef(false)
  const notifiedRef = useRef(false)

  useEffect(() => {
    if (!import.meta.env.PROD || registeredRef.current) return undefined
    registeredRef.current = true

    let cancelled = false
    let checkTimer = null
    let checkNow = null

    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return
        registerSW({
          immediate: true,
          // The browser only looks for a new worker when the page navigates, and a tab can stay open
          // for a whole shift. Asking once a minute is what makes the prompt arrive while somebody is
          // still looking at the old build. Paused while the tab is hidden; the visibility change
          // below asks immediately.
          onRegisteredSW(_url, registration) {
            if (!registration || cancelled) return
            checkNow = () => {
              if (document.visibilityState === 'visible') registration.update().catch(() => {})
            }
            checkTimer = window.setInterval(checkNow, UPDATE_CHECK_MS)
            document.addEventListener('visibilitychange', checkNow)
          },
          onNeedRefresh() {
            if (shouldDeferReload(window.location.pathname)) return
            if (notifiedRef.current) return
            notifiedRef.current = true
            toast.info('A new version of NAMMES Hub is ready.', {
              sticky: true,
              actionLabel: 'Reload',
              // Not `updateSW`: activating the waiting worker still leaves the old shell in the
              // precache it was installed with, and a tab has come back from that reload on the same
              // dead build. Dropping the caches makes this the one button that has to work.
              onAction: () => forceFreshLoad(),
            })
          },
        })
      })
      // A blocked or unsupported registration is not a page error: the site works uncached.
      .catch(() => {})

    return () => {
      cancelled = true
      if (checkTimer) window.clearInterval(checkTimer)
      if (checkNow) document.removeEventListener('visibilitychange', checkNow)
    }
  }, [toast])

  return null
}
