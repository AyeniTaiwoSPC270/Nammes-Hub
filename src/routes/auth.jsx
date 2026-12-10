import { lazyRetry } from '../lib/lazyRetry'
import GuestRoute from '../components/GuestRoute'

const Login = lazyRetry(() => import('../pages/Login'))
const Account = lazyRetry(() => import('../pages/Account'))
const Signup = lazyRetry(() => import('../pages/Signup'))
const ForgotPassword = lazyRetry(() => import('../pages/ForgotPassword'))
const ResetPassword = lazyRetry(() => import('../pages/ResetPassword'))

// Rendered inside Layout.
export const authRoutes = [
  // Signing in is pointless once you are signed in, so these three bounce a session that is
  // already there. /reset-password is outside the guard on purpose — see GuestRoute.
  {
    element: <GuestRoute />,
    children: [
      { path: 'login', element: <Login /> },
      { path: 'signup', element: <Signup /> },
      { path: 'forgot-password', element: <ForgotPassword /> },
    ],
  },
  { path: 'reset-password', element: <ResetPassword /> },
  { path: 'account', element: <Account /> },
]
