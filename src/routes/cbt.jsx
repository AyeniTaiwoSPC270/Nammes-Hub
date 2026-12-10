import { lazyRetry } from '../lib/lazyRetry'
import FeatureGate from '../components/FeatureGate'
import { page } from './page'

const CbtHome = lazyRetry(() => import('../pages/cbt/CbtHome'))
const CbtStart = lazyRetry(() => import('../pages/cbt/CbtStart'))
const CbtExam = lazyRetry(() => import('../pages/cbt/CbtExam'))
const CbtMake = lazyRetry(() => import('../pages/cbt/CbtMake'))

// Full-screen: an exam has no site chrome to distract from the clock.
export const cbtRoutes = [
  {
    path: 'cbt',
    element: (
      <FeatureGate flag="cbt_enabled" title="CBT is paused">
        {page(CbtHome)}
      </FeatureGate>
    ),
  },
  {
    path: 'cbt/make',
    element: (
      <FeatureGate flag="cbt_enabled" title="CBT is paused">
        {page(CbtMake)}
      </FeatureGate>
    ),
  },
  {
    path: 'cbt/:code',
    element: (
      <FeatureGate flag="cbt_enabled" title="CBT is paused">
        {page(CbtStart)}
      </FeatureGate>
    ),
  },
  {
    path: 'cbt/:code/exam',
    element: (
      <FeatureGate flag="cbt_enabled" title="CBT is paused">
        {page(CbtExam)}
      </FeatureGate>
    ),
  },
]
