import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './lib/AuthContext.jsx'
import { ThemeProvider } from './lib/ThemeContext.jsx'
import { HolidayThemeProvider } from './lib/HolidayThemeProvider.jsx'
import { ToastProvider } from './lib/ToastContext.jsx'
import { TourProvider } from './lib/TourContext.jsx'
import { ChromeProvider } from './lib/ChromeContext.jsx'
import { queryClient } from './lib/queryClient.js'
import { notifyIfNewDeploy, recoverFromStaleBuild } from './lib/appUpdate.js'
import { initErrorTracking } from './lib/errorTracking.js'

initErrorTracking()

// Dynamically imported so `web-vitals` stays out of the main chunk, and guarded here as well as inside the module so a
// development build never even fetches it.
if (import.meta.env.PROD) import('./lib/vitals.js').then(({ startVitals }) => startVitals()).catch(() => {})

// Deliberately no event.preventDefault(). Vite treats a prevented event as "handled" and resolves the failed
// dynamic import() to `undefined` instead of rejecting, so React.lazy then throws "undefined is not an object
// (evaluating 'e._result.default')" and `.then(({ x }) => ...)` throws a destructuring error -- neither
// matches isStaleChunkError, so the tab skipped recovery and showed the error screen. Left unprevented, the
// real "failed to fetch dynamically imported module" error reaches lazyRetry and the boundary, which both
// recognise it.
window.addEventListener('vite:preloadError', () => {
  // A chunk that no longer exists never comes back from the network, so go to the current build
  // rather than offer a refresh the precached shell would answer with the same dead chunk. The
  // recovery has its own cooldown and stays off the live routes; only then is a prompt the answer.
  if (!recoverFromStaleBuild()) notifyIfNewDeploy()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          {/* Inside ThemeProvider on purpose: the holiday overlay re-reads light/dark and re-writes its
              custom properties when the reader toggles. */}
          <HolidayThemeProvider>
            <AuthProvider>
              <ToastProvider>
                <TourProvider>
                  <ChromeProvider>
                    <App />
                  </ChromeProvider>
                </TourProvider>
              </ToastProvider>
            </AuthProvider>
          </HolidayThemeProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
