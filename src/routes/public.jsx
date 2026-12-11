import { lazyRetry } from '../lib/lazyRetry'

const Home = lazyRetry(() => import('../pages/Home'))
const About = lazyRetry(() => import('../pages/About'))
const Excos = lazyRetry(() => import('../pages/Excos'))
const Contact = lazyRetry(() => import('../pages/Contact'))
const Privacy = lazyRetry(() => import('../pages/Privacy'))
const Follow = lazyRetry(() => import('../pages/Follow'))
const Quizzes = lazyRetry(() => import('../features/quiz/pages/Quizzes'))
const Forms = lazyRetry(() => import('../features/forms/pages/Forms'))
const FormDetail = lazyRetry(() => import('../features/forms/pages/FormDetail'))
const Merch = lazyRetry(() => import('../pages/Merch'))
const MerchItem = lazyRetry(() => import('../pages/MerchItem'))
const MerchOrders = lazyRetry(() => import('../pages/MerchOrders'))
const MerchOrder = lazyRetry(() => import('../pages/MerchOrder'))

// The marketing-and-shop half of the site. Everything here renders inside Layout, so no route
// brings its own Suspense — Layout already wraps its outlet in one with a route skeleton.
export const publicRoutes = [
  { index: true, element: <Home /> },
  { path: 'about', element: <About /> },
  { path: 'excos', element: <Excos /> },
  { path: 'contact', element: <Contact /> },
  { path: 'privacy', element: <Privacy /> },
  // Where the printed QR code lands. Its own page rather than the footer, because a poster has one
  // job: show the socials and get out of the way.
  { path: 'follow', element: <Follow /> },
  { path: 'quiz', element: <Quizzes /> },
  { path: 'forms', element: <Forms /> },
  { path: 'forms/:id', element: <FormDetail /> },
  // Static routes before the `:id` one; React Router ranks them, but keeping the order
  // obvious means /merch/orders can never be read as an item called "orders".
  { path: 'merch', element: <Merch /> },
  { path: 'merch/orders', element: <MerchOrders /> },
  { path: 'merch/orders/:code', element: <MerchOrder /> },
  { path: 'merch/:id', element: <MerchItem /> },
]
