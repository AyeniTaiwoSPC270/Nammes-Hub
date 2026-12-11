import { shouldDeferReload } from './swUpdate'

const listeners = new Set()

const ENTRY_SCRIPT_PATTERN = /\/assets\/index-[\w-]+\.js/

// Set once by ServiceWorkerUpdater, which owns the generated `updateSW(reload)` handle. A stale
// build is usually an old *shell* served by the old precache, so a plain reload can land on the same
// dead chunk; activating the waiting worker is what puts the tab on the new shell.
let applyServiceWorkerUpdate = null

export function setServiceWorkerUpdate(fn) {
  applyServiceWorkerUpdate = fn
}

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

// True only when the deployed index.html points at a different entry bundle
// than the one this tab loaded, i.e. a real new deploy.
export async function hasNewDeploy() {
  const baseline = getBaselineEntry()
  if (!baseline) return false
  try {
    const res = await fetch('/index.html', { cache: 'no-store' })
    const latest = (await res.text()).match(ENTRY_SCRIPT_PATTERN)?.[0]
    return Boolean(latest && latest !== baseline)
  } catch {
    return false
  }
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

const RELOAD_KEY = 'nammes-stale-build-reload'
const RELOAD_COOLDOWN_MS = 30000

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
 * When a service worker owns the page, its waiting update is applied first: the old precache would
 * otherwise serve the same old shell again. The timer is the fallback for a registration that had no
 * waiting worker, so the navigation at least asks the network for a fresh shell.
 */
export function recoverFromStaleBuild() {
  if (typeof window === 'undefined') return false
  if (shouldDeferReload(window.location?.pathname)) return false

  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY)) || 0
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return false
  }

  if (applyServiceWorkerUpdate) {
    applyServiceWorkerUpdate()
    window.setTimeout(() => window.location.reload(), 2000)
    return true
  }

  window.location.reload()
  return true
}
