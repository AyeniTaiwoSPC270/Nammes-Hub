import { shouldDeferReload } from './swUpdate'

const listeners = new Set()

const ENTRY_SCRIPT_PATTERN = /\/assets\/index-[\w-]+\.js/

export function notifyUpdateAvailable() {
  listeners.forEach((fn) => fn())
}

export function onUpdateAvailable(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getBaselineEntry() {
  const script = document.querySelector('script[type="module"][src*="/assets/"]')
  return script?.getAttribute('src')?.match(ENTRY_SCRIPT_PATTERN)?.[0]
}

// The entry bundle the server is serving right now, or null when it cannot be read.
export async function getLatestDeployEntry() {
  try {
    const res = await fetch('/index.html', { cache: 'no-store' })
    return (await res.text()).match(ENTRY_SCRIPT_PATTERN)?.[0] ?? null
  } catch {
    return null
  }
}

// True only when the deployed index.html points at a different entry bundle
// than the one this tab loaded, i.e. a real new deploy.
export async function hasNewDeploy() {
  const baseline = getBaselineEntry()
  if (!baseline) return false
  const latest = await getLatestDeployEntry()
  return Boolean(latest && latest !== baseline)
}

export async function notifyIfNewDeploy() {
  if (await hasNewDeploy()) notifyUpdateAvailable()
}

/**
 * The messages a browser produces when a hashed asset from an older build has been deleted by a
 * deploy. Chrome, Firefox, Safari and webpack each word it differently, so every one is listed --
 * matching only Chrome's is how the same bug survives on an iPhone.
 */
const STALE_ASSET_PATTERNS = [
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'chunkloaderror',
  'loading chunk',
  'unable to preload css',
]

export function isStaleChunkError(error) {
  if (!error) return false
  const text = `${error.name ?? ''} ${error.message ?? error}`.toLowerCase()
  return STALE_ASSET_PATTERNS.some((pattern) => text.includes(pattern))
}

// Unregistering and emptying the caches is the only recovery that survives a service worker, and it
// can be slow on a tab that is already struggling, so the reload never waits on it for long.
const CLEANUP_TIMEOUT_MS = 1500

async function dropCachedShell() {
  try {
    const registrations = (await window.navigator?.serviceWorker?.getRegistrations?.()) || []
    await Promise.all(registrations.map((registration) => registration.unregister()))
  } catch {
    // A browser that refuses to unregister is still allowed to try the network.
  }
  try {
    const names = (await window.caches?.keys?.()) || []
    await Promise.all(names.map((name) => window.caches.delete(name)))
  } catch {
    // Same for a cache that will not open.
  }
}

/**
 * Load whatever the server has now, whatever this tab is holding.
 *
 * `location.reload()` is not enough once a service worker owns the page: it answers the navigation
 * with the precached shell, so a tab stuck on a deleted build reloads onto the same deleted build and
 * the error screen never goes away -- the reload button looks broken, and pressing it again changes
 * nothing. Dropping the registrations and the caches first makes the navigation a plain network load;
 * ServiceWorkerUpdater registers a fresh worker on the way back in.
 *
 * Only ever called from a broken page or an explicit "load the new version", never on a normal load:
 * it costs the offline shell until the new worker installs.
 */
export async function forceFreshLoad() {
  if (typeof window === 'undefined') return
  await Promise.race([
    dropCachedShell(),
    new Promise((resolve) => window.setTimeout(resolve, CLEANUP_TIMEOUT_MS)),
  ])
  window.location.reload()
}

const RELOAD_KEY = 'nammes-stale-build-reload'
const RELOAD_COOLDOWN_MS = 30000

// One stale build usually fails three times in a row -- the preload event, lazyRetry, then the error
// boundary. Only the first call may start the reload; the others must still be told one is on its way,
// or the boundary sees the cooldown, reads it as "no recovery coming", and flashes the error screen
// while the caches are being cleared. Never reset: the reload replaces the page, and forceFreshLoad
// always ends in one.
let recoveryInFlight = false

export function isRecoveringFromStaleBuild() {
  return recoveryInFlight
}

/**
 * Reload a tab whose build no longer exists: the one recovery that works, once.
 *
 * Gated three ways, because a reload loop is worse than the error screen:
 *   * the cooldown in sessionStorage, so a failure that is not a deploy (a genuinely broken chunk)
 *     shows the error screen on the second attempt rather than reloading forever;
 *   * no reload at all when storage is blocked, because nothing would survive the reload to stop the
 *     loop;
 *   * the live-game routes are left alone -- a reload mid-question ends every player's answer.
 *
 * Returns synchronously, because the callers are error handlers that need to know whether recovery is
 * on its way before they render anything; the reload itself happens once the caches are gone.
 */
export function recoverFromStaleBuild() {
  if (typeof window === 'undefined') return false
  if (shouldDeferReload(window.location?.pathname)) return false
  if (recoveryInFlight) return true

  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY)) || 0
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return false
  }

  recoveryInFlight = true
  forceFreshLoad()
  return true
}
