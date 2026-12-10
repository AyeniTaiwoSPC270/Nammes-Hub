// Paths where a page reload is a lost game rather than a refresh: the phone client, the projector, and an exam.
const LIVE_ROUTES = ['/play', '/host', '/cbt']

/**
 * Whether the "new version" prompt must wait.
 *
 * An update toast that reloads mid-question ends every player's answer and cannot be undone, so the
 * prompt is withheld on the three routes where a reload destroys work. The service worker still
 * updates; the page picks it up the next time somebody leaves the game.
 */
export function shouldDeferReload(pathname) {
  const path = String(pathname ?? '')
  return LIVE_ROUTES.some((route) => path === route || path.startsWith(`${route}/`))
}
