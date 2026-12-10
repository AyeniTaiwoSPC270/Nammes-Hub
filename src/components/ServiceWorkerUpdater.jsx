import { useEffect } from 'react'
import { useToast } from '../lib/ToastContext'
import { shouldDeferReload } from '../lib/swUpdate'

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

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined

    let cancelled = false
    let updateSW = null

    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return
        updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            if (shouldDeferReload(window.location.pathname)) return
            toast.info('A new version of NAMMES Hub is ready.', {
              sticky: true,
              actionLabel: 'Reload',
              onAction: () => updateSW?.(true),
            })
          },
        })
      })
      // A blocked or unsupported registration is not a page error: the site works uncached.
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [toast])

  return null
}
