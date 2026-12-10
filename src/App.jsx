import { Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import AppUpdateNotifier from './components/AppUpdateNotifier'
import ServiceWorkerUpdater from './components/ServiceWorkerUpdater'
import PageViewTracker from './components/PageViewTracker'
import { useAuth } from './lib/AuthContext'
import { useOwnAdminRowQuery } from './data/admins'
import { useSiteContentQuery } from './data/siteContent'
import { lazyRetry } from './lib/lazyRetry'
import { routes } from './routes'

const Maintenance = lazyRetry(() => import('./pages/Maintenance'))

function MaintenanceGate({ children }) {
  const location = useLocation()
  const { user } = useAuth()
  const siteContentQuery = useSiteContentQuery()
  const adminRowQuery = useOwnAdminRowQuery(user?.id)

  const isMaintenanceOn = Boolean(siteContentQuery.data?.maintenance_mode)
  const isAdmin = Boolean(adminRowQuery.data)
  const isLoginPage = location.pathname === '/login'

  if (isMaintenanceOn && !isAdmin && !isLoginPage) {
    return (
      <Suspense fallback={null}>
        <Maintenance />
      </Suspense>
    )
  }

  return children
}

// Guard nodes in the registry have no path, so they need a key of their own; index is stable here
// because the table is static and never reordered at runtime.
function renderRoute(route, position) {
  return (
    <Route
      key={route.path ?? `guard-${position}`}
      path={route.path}
      index={route.index}
      element={route.element}
    >
      {route.children?.map(renderRoute)}
    </Route>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppUpdateNotifier />
      <ServiceWorkerUpdater />
      {/* One view per path, for every route. Fire-and-forget: a failed beacon is never a page error. */}
      <PageViewTracker />
      <MaintenanceGate>
        <Routes>{routes.map(renderRoute)}</Routes>
      </MaintenanceGate>
    </ErrorBoundary>
  )
}
