import { lazyRetry } from '../lib/lazyRetry'
import AdminRoute from '../components/AdminRoute'
import AdminLayout from '../components/admin/AdminLayout'
import FeatureGate from '../components/FeatureGate'

const Admin = lazyRetry(() => import('../pages/Admin'))
const AdminAnalytics = lazyRetry(() => import('../pages/admin/AdminAnalytics'))
const AdminNews = lazyRetry(() => import('../pages/admin/AdminNews'))
const AdminHandbook = lazyRetry(() => import('../pages/admin/AdminHandbook'))
const AdminOpportunities = lazyRetry(() => import('../pages/admin/AdminOpportunities'))
const AdminEvents = lazyRetry(() => import('../pages/admin/AdminEvents'))
const AdminEventGallery = lazyRetry(() => import('../pages/admin/AdminEventGallery'))
const AdminHomeContent = lazyRetry(() => import('../pages/admin/AdminHomeContent'))
const AdminSiteLinks = lazyRetry(() => import('../pages/admin/AdminSiteLinks'))
const AdminPageBanners = lazyRetry(() => import('../pages/admin/AdminPageBanners'))
const AdminResources = lazyRetry(() => import('../pages/admin/AdminResources'))
const AdminExcos = lazyRetry(() => import('../pages/admin/AdminExcos'))
const AdminUsers = lazyRetry(() => import('../pages/admin/AdminUsers'))
const AdminMessages = lazyRetry(() => import('../pages/admin/AdminMessages'))
const AdminSystem = lazyRetry(() => import('../pages/admin/AdminSystem'))
const AdminSecurity = lazyRetry(() => import('../pages/admin/AdminSecurity'))
const AdminReviews = lazyRetry(() => import('../pages/admin/AdminReviews'))
const AdminBroadcasts = lazyRetry(() => import('../pages/admin/AdminBroadcasts'))
const AdminEmailTemplates = lazyRetry(() => import('../pages/admin/AdminEmailTemplates'))
const AdminOutlines = lazyRetry(() => import('../features/outlines/pages/AdminOutlines'))
const AdminSubmissions = lazyRetry(() => import('../pages/admin/AdminSubmissions'))
const AdminTimetables = lazyRetry(() => import('../pages/admin/AdminTimetables'))
const AdminCalendar = lazyRetry(() => import('../features/calendar/pages/AdminCalendar'))
const AdminMerch = lazyRetry(() => import('../pages/admin/AdminMerch'))
const AdminHodGames = lazyRetry(() => import('../pages/admin/AdminHodGames'))
const AdminHolidays = lazyRetry(() => import('../pages/admin/AdminHolidays'))
const AdminForms = lazyRetry(() => import('../features/forms/pages/AdminForms'))
const AdminFormEditor = lazyRetry(() => import('../features/forms/pages/AdminFormEditor'))
const AdminFormResponses = lazyRetry(() => import('../features/forms/pages/AdminFormResponses'))
const AdminAwards = lazyRetry(() => import('../features/awards/pages/AdminAwards'))
const AdminAwardSeason = lazyRetry(() => import('../features/awards/pages/AdminAwardSeason'))
const AdminAwardCurate = lazyRetry(() => import('../features/awards/pages/AdminAwardCurate'))
const AdminAwardResults = lazyRetry(() => import('../features/awards/pages/AdminAwardResults'))
const AdminQuizzes = lazyRetry(() => import('../features/quiz/pages/AdminQuizzes'))
const AdminQuizEditor = lazyRetry(() => import('../features/quiz/pages/AdminQuizEditor'))
const AdminQuizStudio = lazyRetry(() => import('../features/quiz/pages/AdminQuizStudio'))
const AdminQuizReport = lazyRetry(() => import('../features/quiz/pages/AdminQuizReport'))
const AdminBattles = lazyRetry(() => import('../features/quiz/pages/AdminBattles'))
const AdminCbt = lazyRetry(() => import('../pages/admin/AdminCbt'))

// One guarded subtree: the hub itself renders its own chrome, every screen below it shares the
// admin shell. Rendered inside Layout, whose outlet already has a Suspense boundary.
export const adminRoutes = [
  {
    element: <AdminRoute />,
    children: [
      { path: 'admin', element: <Admin /> },
      {
        element: <AdminLayout />,
        children: [
          { path: 'admin/analytics', element: <AdminAnalytics /> },
          { path: 'admin/home', element: <AdminHomeContent /> },
          { path: 'admin/links', element: <AdminSiteLinks /> },
          { path: 'admin/banners', element: <AdminPageBanners /> },
          { path: 'admin/news', element: <AdminNews /> },
          { path: 'admin/handbook', element: <AdminHandbook /> },
          { path: 'admin/opportunities', element: <AdminOpportunities /> },
          { path: 'admin/events', element: <AdminEvents /> },
          { path: 'admin/events/:id/gallery', element: <AdminEventGallery /> },
          { path: 'admin/resources', element: <AdminResources /> },
          { path: 'admin/excos', element: <AdminExcos /> },
          { path: 'admin/users', element: <AdminUsers /> },
          { path: 'admin/messages', element: <AdminMessages /> },
          { path: 'admin/system', element: <AdminSystem /> },
          { path: 'admin/security', element: <AdminSecurity /> },
          { path: 'admin/reviews', element: <AdminReviews /> },
          {
            path: 'admin/broadcasts',
            element: (
              <FeatureGate flag="broadcasts" title="Broadcasts are paused">
                <AdminBroadcasts />
              </FeatureGate>
            ),
          },
          { path: 'admin/email-templates', element: <AdminEmailTemplates /> },
          { path: 'admin/outlines', element: <AdminOutlines /> },
          { path: 'admin/submissions', element: <AdminSubmissions /> },
          { path: 'admin/timetables', element: <AdminTimetables /> },
          { path: 'admin/calendar', element: <AdminCalendar /> },
          { path: 'admin/merch', element: <AdminMerch /> },
          { path: 'admin/hod-games', element: <AdminHodGames /> },
          { path: 'admin/holidays', element: <AdminHolidays /> },
          { path: 'admin/forms', element: <AdminForms /> },
          { path: 'admin/forms/new', element: <AdminFormEditor /> },
          { path: 'admin/forms/:id/edit', element: <AdminFormEditor /> },
          { path: 'admin/forms/:id/responses', element: <AdminFormResponses /> },
          { path: 'admin/quizzes', element: <AdminQuizzes /> },
          { path: 'admin/quizzes/new', element: <AdminQuizEditor /> },
          { path: 'admin/quizzes/:id/edit', element: <AdminQuizEditor /> },
          { path: 'admin/quizzes/:id/studio', element: <AdminQuizStudio /> },
          { path: 'admin/quizzes/games/:sessionId', element: <AdminQuizReport /> },
          { path: 'admin/quizzes/battles', element: <AdminBattles /> },
          { path: 'admin/cbt', element: <AdminCbt /> },
          { path: 'admin/awards', element: <AdminAwards /> },
          { path: 'admin/awards/new', element: <AdminAwardSeason /> },
          { path: 'admin/awards/:seasonId/edit', element: <AdminAwardSeason /> },
          { path: 'admin/awards/:seasonId/categories/:categoryId/curate', element: <AdminAwardCurate /> },
          { path: 'admin/awards/:seasonId/results', element: <AdminAwardResults /> },
        ],
      },
    ],
  },
]
