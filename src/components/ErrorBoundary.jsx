import { Component } from 'react'
import ErrorState from './ui/ErrorState'
import Offline from '../pages/Offline'
import { reportError } from '../lib/errorTracking'
import { useOnlineStatus } from '../lib/useOnlineStatus'
import { isStaleChunkError, isRecoveringFromStaleBuild, recoverFromStaleBuild, forceFreshLoad } from '../lib/appUpdate'

// A page that failed to load while offline can only be fixed by loading it again, so once the link is back
// the app reloads itself. The cooldown stops a page that keeps failing from reloading in a loop.
const RELOAD_KEY = 'nammes-offline-reload'
const RELOAD_COOLDOWN_MS = 30000

function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // With storage blocked there is nothing that survives a reload to guard against a loop, and a plain
    // variable would not help either because the reload restarts the script. So skip the automatic reload
    // entirely; the generic error screen still offers a Reload button for the user to press.
    return
  }
  window.location.reload()
}

class Boundary extends Component {
  state = { hasError: false, sawOutage: false, errorMessage: '', copied: false, recovering: false }

  static getDerivedStateFromError(error) {
    // When lazyRetry or the preload handler has already started the reload, the first render after the
    // throw must be the "loading the latest version" panel, not the error screen for a frame or two.
    const recovering = isStaleChunkError(error) && isRecoveringFromStaleBuild()
    return { hasError: true, errorMessage: error?.message || String(error ?? ''), recovering }
  }

  // The digest is whatever a maintainer needs to find the failure — never a stack trace on screen.
  async copyDiagnostics() {
    const text = [
      `Path: ${window.location.pathname}`,
      `Time: ${new Date().toISOString()}`,
      `Error: ${this.state.errorMessage || 'unknown'}`,
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      this.setState({ copied: true })
    } catch {
      // Clipboard permission is not something to fail a failure screen over.
    }
  }

  componentDidCatch(error, info) {
    console.error('Unhandled render error:', error, info)
    // A chunk from an older build can also reach this boundary -- a plain `lazy()` in an admin screen,
    // not every import goes through lazyRetry. Recover the same way rather than blaming the page.
    if (isStaleChunkError(error) && recoverFromStaleBuild()) {
      this.setState({ recovering: true })
      return
    }
    reportError(error, { componentStack: info?.componentStack })
  }

  componentDidUpdate(prevProps) {
    const { status } = this.props
    const { hasError, sawOutage } = this.state
    if (!hasError) return
    if (!sawOutage && (status === 'offline' || status === 'checking')) {
      this.setState({ sawOutage: true })
      return
    }
    if (sawOutage && prevProps.status !== 'online' && status === 'online') reloadOnce()
  }

  render() {
    const { hasError, sawOutage, recovering } = this.state
    const { status, retry } = this.props

    // The reload is already on its way, and it can take a moment while a waiting service worker
    // activates. "Couldn't load this" for those two seconds is exactly the screen this avoids.
    if (hasError && recovering) {
      return (
        <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-6">
          <div className="rounded-lg border border-hairline bg-surface p-10 text-center shadow-md">
            <p className="text-ink-muted">Loading the latest version of NAMMES HUB…</p>
          </div>
        </div>
      )
    }

    if (hasError) {
      // Once an outage has been seen, the offline screen stays up through recovery. Its 'online' state is
      // a Reload button, which also covers the case where the automatic reload is held back by the cooldown.
      if (status === 'offline' || status === 'checking' || (sawOutage && status === 'online')) {
        return <Offline status={status} onRetry={retry} />
      }
      return (
        <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-6">
          <ErrorState
            message="The page ran into a problem. Reloading usually fixes it."
            onRetry={() => {
              // A plain reload is answered by the precached shell when a service worker is in charge,
              // so the same broken build comes back and the button reads as dead. forceFreshLoad drops
              // that shell; the panel below says a load is happening while the caches are cleared.
              this.setState({ recovering: true })
              forceFreshLoad()
            }}
            action={{
              label: this.state.copied ? 'Copied' : 'Copy diagnostics',
              onClick: () => this.copyDiagnostics(),
            }}
          />
        </div>
      )
    }
    return this.props.children
  }
}

export default function ErrorBoundary({ children }) {
  const { status, retry } = useOnlineStatus()
  return (
    <Boundary status={status} retry={retry}>
      {children}
    </Boundary>
  )
}
