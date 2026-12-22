import { lazyRetry } from '../lib/lazyRetry'
import AdminRoute from '../components/AdminRoute'
import AdminLayout from '../features/admin/components/AdminLayout'
import FeatureGate from '../components/FeatureGate'

const Admin = lazyRetry(() => import('../features/admin/pages/Admin'))
const AdminAnalytics = lazyRetry(() => import('../features/admin/pages/AdminAnalytics'))
const AdminNews = lazyRetry(() => import('../features/admin/pages/AdminNews'))
const AdminHandbook = lazyRetry(() => import('../features/admin/pages/AdminHandbook'))
const AdminOpportunities = lazyRetry(() => import('../features/admin/pages/AdminOpportunities'))
const AdminEvents = lazyRetry(() => import('../features/admin/pages/AdminEvents'))
const AdminEventGallery = lazyRetry(() => import('../features/admin/pages/AdminEventGallery'))
const AdminHomeContent = lazyRetry(() => import('../features/admin/pages/AdminHomeContent'))
const AdminSiteLinks = lazyRetry(() => import('../features/admin/pages/AdminSiteLinks'))
const AdminPageBanners = lazyRetry(() => import('../features/admin/pages/AdminPageBanners'))
const AdminResources = lazyRetry(() => import('../features/admin/pages/AdminResources'))
const AdminExcos = lazyRetry(() => import('../features/admin/pages/AdminExcos'))
const AdminUsers = lazyRetry(() => import('../features/admin/pages/AdminUsers'))
const AdminMessages = lazyRetry(() => import('../features/admin/pages/AdminMessages'))
const AdminSystem = lazyRetry(() => import('../features/admin/pages/AdminSystem'))
const AdminSecurity = lazyRetry(() => import('../features/admin/pages/AdminSecurity'))
const AdminReviews = lazyRetry(() => import('../features/admin/pages/AdminReviews'))
const AdminBroadcasts = lazyRetry(() => import('../features/admin/pages/AdminBroadcasts'))
const AdminEmailTemplates = lazyRetry(() => import('../features/admin/pages/AdminEmailTemplates'))
const AdminOutlines = lazyRetry(() => import('../features/outlines/pages/AdminOutlines'))
const AdminSubmissions = lazyRetry(() => import('../features/admin/pages/AdminSubmissions'))
const AdminTimetables = lazyRetry(() => import('../features/admin/pages/AdminTimetables'))
const AdminCalendar = lazyRetry(() => import('../features/calendar/pages/AdminCalendar'))
const AdminMerch = lazyRetry(() => import('../features/admin/pages/AdminMerch'))
const AdminHodGames = lazyRetry(() => import('../features/admin/pages/AdminHodGames'))
const AdminSpotlight = lazyRetry(() => import('../features/admin/pages/AdminSpotlight'))
const AdminBlog = lazyRetry(() => import('../features/admin/pages/AdminBlog'))
const AdminHolidays = lazyRetry(() => import('../features/admin/pages/AdminHolidays'))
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
const AdminCbt = lazyRetry(() => import('../features/admin/pages/AdminCbt'))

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
          { path: 'admin/spotlight', element: <AdminSpotlight /> },
          { path: 'admin/blog', element: <AdminBlog /> },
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
