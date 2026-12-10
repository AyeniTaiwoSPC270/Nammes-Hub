import { Suspense } from 'react'
import { lazyRetry } from '../lib/lazyRetry'
import Layout from '../components/Layout'
import Offline from '../pages/Offline'
import { page } from './page'
import { publicRoutes } from './public'
import { academicRoutes } from './academics'
import { communityRoutes } from './community'
import { authRoutes } from './auth'
import { quizRoutes } from './quiz'
import { cbtRoutes } from './cbt'
import { adminRoutes } from './admin'

const Maintenance = lazyRetry(() => import('../pages/Maintenance'))
const NotFound = lazyRetry(() => import('../pages/NotFound'))

// The route table. Guard nodes carry only an `element`; leaf nodes carry a `path` (or `index`).
// App.jsx maps this straight onto <Route>, so anything added here is a route and nothing else is.
export const routes = [
  { path: 'maintenance', element: page(Maintenance) },
  // Not the normal way to reach the screen: ErrorBoundary shows it when a page fails to load with no
  // connection. This route exists so it can be reviewed without pulling the network.
  {
    path: 'offline',
    element: (
      <Suspense fallback={null}>
        <Offline status="offline" onRetry={() => window.location.reload()} />
      </Suspense>
    ),
  },
  ...quizRoutes,
  ...cbtRoutes,
  {
    element: <Layout />,
    children: [
      ...publicRoutes,
      ...academicRoutes,
      ...communityRoutes,
      ...authRoutes,
      ...adminRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
]
