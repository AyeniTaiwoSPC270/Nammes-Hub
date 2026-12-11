import { useEffect, useRef } from 'react'
import { useToast } from '../lib/ToastContext'
import { shouldDeferReload } from '../lib/swUpdate'
import { setServiceWorkerUpdate } from '../lib/appUpdate'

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
    let updateSW = null

    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return
        updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (shouldDeferReload(window.location.pathname)) return
            if (notifiedRef.current) return
            notifiedRef.current = true
            toast.info('A new version of NAMMES Hub is ready.', {
              sticky: true,
              actionLabel: 'Reload',
              onAction: () => updateSW?.(true),
            })
          },
        })
        // A stale-build recovery has to activate the waiting worker, or the old precache serves the
        // same dead chunk again. `true` is "skip waiting and reload" -- the user is not mid-game when
        // this is called, because recoverFromStaleBuild defers on the live routes.
        setServiceWorkerUpdate(() => updateSW?.(true))
      })
      // A blocked or unsupported registration is not a page error: the site works uncached.
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [toast])

  return null
}
