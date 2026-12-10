import { Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import ErrorBoundary from './components/ErrorBoundary'
import AdminRoute from './components/AdminRoute'
import GuestRoute from './components/GuestRoute'
import AdminLayout from './components/admin/AdminLayout'
import AppUpdateNotifier from './components/AppUpdateNotifier'
import PageViewTracker from './components/PageViewTracker'
import { useAuth } from './lib/AuthContext'
import { useOwnAdminRowQuery } from './data/admins'
import { useSiteContentQuery } from './data/siteContent'
import { lazyRetry } from './lib/lazyRetry'
import Offline from './pages/Offline'
import FeatureGate from './components/FeatureGate'

const Maintenance = lazyRetry(() => import('./pages/Maintenance'))

const Home = lazyRetry(() => import('./pages/Home'))
const About = lazyRetry(() => import('./pages/About'))
const Excos = lazyRetry(() => import('./pages/Excos'))
const Contact = lazyRetry(() => import('./pages/Contact'))
const Privacy = lazyRetry(() => import('./pages/Privacy'))
const Follow = lazyRetry(() => import('./pages/Follow'))
const NotFound = lazyRetry(() => import('./pages/NotFound'))
const Outlines = lazyRetry(() => import('./pages/Outlines'))
const Curriculum = lazyRetry(() => import('./pages/Curriculum'))
const OutlineLevel = lazyRetry(() => import('./pages/outlines/OutlineLevel'))
const OutlineCourses = lazyRetry(() => import('./pages/outlines/OutlineCourses'))
const OutlineDetail = lazyRetry(() => import('./pages/outlines/OutlineDetail'))
const Timetable = lazyRetry(() => import('./pages/Timetable'))
const TimetableLevel = lazyRetry(() => import('./pages/timetable/TimetableLevel'))
const Events = lazyRetry(() => import('./pages/Events'))
const EventDetail = lazyRetry(() => import('./pages/EventDetail'))
const Calendar = lazyRetry(() => import('./pages/Calendar'))
const HodGames = lazyRetry(() => import('./pages/HodGames'))
const HodVote = lazyRetry(() => import('./pages/HodVote'))
const HodPredict = lazyRetry(() => import('./pages/HodPredict'))
const HodLeaderboard = lazyRetry(() => import('./pages/HodLeaderboard'))
const HodSport = lazyRetry(() => import('./pages/HodSport'))
const HodMatch = lazyRetry(() => import('./pages/HodMatch'))
const HodStats = lazyRetry(() => import('./pages/HodStats'))
const HodTeams = lazyRetry(() => import('./pages/HodTeams'))
const HodPlayers = lazyRetry(() => import('./pages/HodPlayers'))
const HodAwards = lazyRetry(() => import('./pages/HodAwards'))
const HodHallOfFame = lazyRetry(() => import('./pages/HodHallOfFame'))
const HodUnsubscribe = lazyRetry(() => import('./pages/HodUnsubscribe'))
const Resources = lazyRetry(() => import('./pages/Resources'))
const ResourceLevel = lazyRetry(() => import('./pages/resources/ResourceLevel'))
const ResourceList = lazyRetry(() => import('./pages/resources/ResourceList'))
const News = lazyRetry(() => import('./pages/News'))
const NewsDetail = lazyRetry(() => import('./pages/NewsDetail'))
const Opportunities = lazyRetry(() => import('./pages/Opportunities'))
const Merch = lazyRetry(() => import('./pages/Merch'))
const MerchItem = lazyRetry(() => import('./pages/MerchItem'))
const MerchOrders = lazyRetry(() => import('./pages/MerchOrders'))
const MerchOrder = lazyRetry(() => import('./pages/MerchOrder'))
const Quizzes = lazyRetry(() => import('./pages/Quizzes'))
const Awards = lazyRetry(() => import('./pages/Awards'))
const Forms = lazyRetry(() => import('./pages/Forms'))
const FormDetail = lazyRetry(() => import('./pages/FormDetail'))
const Cgpa = lazyRetry(() => import('./pages/Cgpa'))
const Login = lazyRetry(() => import('./pages/Login'))
const Account = lazyRetry(() => import('./pages/Account'))
const Signup = lazyRetry(() => import('./pages/Signup'))
const ForgotPassword = lazyRetry(() => import('./pages/ForgotPassword'))
const ResetPassword = lazyRetry(() => import('./pages/ResetPassword'))
const Admin = lazyRetry(() => import('./pages/Admin'))
const AdminAnalytics = lazyRetry(() => import('./pages/admin/AdminAnalytics'))
const AdminNews = lazyRetry(() => import('./pages/admin/AdminNews'))
const AdminHandbook = lazyRetry(() => import('./pages/admin/AdminHandbook'))
const AdminOpportunities = lazyRetry(() => import('./pages/admin/AdminOpportunities'))
const AdminEvents = lazyRetry(() => import('./pages/admin/AdminEvents'))
const AdminEventGallery = lazyRetry(() => import('./pages/admin/AdminEventGallery'))
const AdminHomeContent = lazyRetry(() => import('./pages/admin/AdminHomeContent'))
const AdminSiteLinks = lazyRetry(() => import('./pages/admin/AdminSiteLinks'))
const AdminPageBanners = lazyRetry(() => import('./pages/admin/AdminPageBanners'))
const AdminResources = lazyRetry(() => import('./pages/admin/AdminResources'))
const AdminExcos = lazyRetry(() => import('./pages/admin/AdminExcos'))
const AdminUsers = lazyRetry(() => import('./pages/admin/AdminUsers'))
const AdminMessages = lazyRetry(() => import('./pages/admin/AdminMessages'))
const AdminSystem = lazyRetry(() => import('./pages/admin/AdminSystem'))
const AdminSecurity = lazyRetry(() => import('./pages/admin/AdminSecurity'))
const AdminReviews = lazyRetry(() => import('./pages/admin/AdminReviews'))
const AdminBroadcasts = lazyRetry(() => import('./pages/admin/AdminBroadcasts'))
const AdminEmailTemplates = lazyRetry(() => import('./pages/admin/AdminEmailTemplates'))
const AdminOutlines = lazyRetry(() => import('./pages/admin/AdminOutlines'))
const AdminSubmissions = lazyRetry(() => import('./pages/admin/AdminSubmissions'))
const AdminTimetables = lazyRetry(() => import('./pages/admin/AdminTimetables'))
const AdminCalendar = lazyRetry(() => import('./pages/admin/AdminCalendar'))
const AdminMerch = lazyRetry(() => import('./pages/admin/AdminMerch'))
const AdminHodGames = lazyRetry(() => import('./pages/admin/AdminHodGames'))
const AdminHolidays = lazyRetry(() => import('./pages/admin/AdminHolidays'))
const AdminForms = lazyRetry(() => import('./pages/admin/AdminForms'))
const AdminFormEditor = lazyRetry(() => import('./pages/admin/AdminFormEditor'))
const AdminFormResponses = lazyRetry(() => import('./pages/admin/AdminFormResponses'))
const AdminAwards = lazyRetry(() => import('./pages/admin/AdminAwards'))
const AdminAwardSeason = lazyRetry(() => import('./pages/admin/AdminAwardSeason'))
const AdminAwardCurate = lazyRetry(() => import('./pages/admin/AdminAwardCurate'))
const AdminAwardResults = lazyRetry(() => import('./pages/admin/AdminAwardResults'))
const AdminQuizzes = lazyRetry(() => import('./pages/admin/AdminQuizzes'))
const AdminQuizEditor = lazyRetry(() => import('./pages/admin/AdminQuizEditor'))
const AdminQuizStudio = lazyRetry(() => import('./pages/admin/AdminQuizStudio'))
const AdminQuizReport = lazyRetry(() => import('./pages/admin/AdminQuizReport'))
const AdminBattles = lazyRetry(() => import('./pages/admin/AdminBattles'))
const HostQuiz = lazyRetry(() => import('./pages/HostQuiz'))
const PlayQuiz = lazyRetry(() => import('./pages/PlayQuiz'))
const PlayLow = lazyRetry(() => import('./pages/PlayLow'))
const PlayHistory = lazyRetry(() => import('./pages/PlayHistory'))
const PlayOpen = lazyRetry(() => import('./pages/PlayOpen'))
const PlayPractice = lazyRetry(() => import('./pages/PlayPractice'))
const PlayBattle = lazyRetry(() => import('./pages/PlayBattle'))
const PracticeList = lazyRetry(() => import('./pages/PracticeList'))
const MakeQuiz = lazyRetry(() => import('./pages/MakeQuiz'))
const CbtHome = lazyRetry(() => import('./pages/cbt/CbtHome'))
const CbtStart = lazyRetry(() => import('./pages/cbt/CbtStart'))
const CbtExam = lazyRetry(() => import('./pages/cbt/CbtExam'))
const CbtMake = lazyRetry(() => import('./pages/cbt/CbtMake'))
const AdminCbt = lazyRetry(() => import('./pages/admin/AdminCbt'))
const CustomSet = lazyRetry(() => import('./pages/CustomSet'))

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

export default function App() {
  return (
    <ErrorBoundary>
      <AppUpdateNotifier />
      {/* One view per path, for every route. Fire-and-forget: a failed beacon is never a page error. */}
      <PageViewTracker />
      <MaintenanceGate>
        <Routes>
          <Route
            path="maintenance"
            element={
              <Suspense fallback={null}>
                <Maintenance />
              </Suspense>
            }
          />
          {/* Not the normal way to reach the screen: ErrorBoundary shows it when a page fails to load with no
              connection. This route exists so it can be reviewed without pulling the network. */}
          <Route
            path="offline"
            element={
              <Suspense fallback={null}>
                <Offline status="offline" onRetry={() => window.location.reload()} />
              </Suspense>
            }
          />
          {/* Full-screen quiz pages: no site header or footer, so they suit a projector and a phone. */}
          <Route
            path="play"
            element={
              <Suspense fallback={null}>
                <PlayQuiz />
              </Suspense>
            }
          />
          {/* The light client. Its own page rather than a mode of /play on purpose: sharing a component is how the
              look system gets back in, and the whole point is that it is not here. */}
          <Route
            path="play/low"
            element={
              <Suspense fallback={null}>
                <PlayLow />
              </Suspense>
            }
          />
          {/* The games this phone has played. No token, no query parameters and no game running. */}
          <Route
            path="play/history"
            element={
              <Suspense fallback={null}>
                <PlayHistory />
              </Suspense>
            }
          />
          {/* The rooms nobody needs a code for. Beside /play rather than on it: /play answers "what is the code". */}
          <Route
            path="play/open"
            element={
              <Suspense fallback={null}>
                <PlayOpen />
              </Suspense>
            }
          />
          {['battle', 'battle/:code'].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                <FeatureGate flag="battles_enabled" title="Battles are paused">
                  <Suspense fallback={null}>
                    <PlayBattle />
                  </Suspense>
                </FeatureGate>
              }
            />
          ))}
          <Route
            path="cbt"
            element={
              <FeatureGate flag="cbt_enabled" title="CBT is paused">
                <Suspense fallback={null}>
                  <CbtHome />
                </Suspense>
              </FeatureGate>
            }
          />
          <Route
            path="cbt/make"
            element={
              <FeatureGate flag="cbt_enabled" title="CBT is paused">
                <Suspense fallback={null}>
                  <CbtMake />
                </Suspense>
              </FeatureGate>
            }
          />
          <Route
            path="cbt/:code"
            element={
              <FeatureGate flag="cbt_enabled" title="CBT is paused">
                <Suspense fallback={null}>
                  <CbtStart />
                </Suspense>
              </FeatureGate>
            }
          />
          <Route
            path="cbt/:code/exam"
            element={
              <FeatureGate flag="cbt_enabled" title="CBT is paused">
                <Suspense fallback={null}>
                  <CbtExam />
                </Suspense>
              </FeatureGate>
            }
          />
          <Route
            path="make"
            element={
              <Suspense fallback={null}>
                <MakeQuiz />
              </Suspense>
            }
          />
          <Route
            path="set/:code"
            element={
              <Suspense fallback={null}>
                <CustomSet />
              </Suspense>
            }
          />
          <Route
            path="practice"
            element={
              <Suspense fallback={null}>
                <PracticeList />
              </Suspense>
            }
          />
          <Route
            path="practice/:quizId"
            element={
              <Suspense fallback={null}>
                <PlayPractice />
              </Suspense>
            }
          />
          <Route element={<AdminRoute />}>
            <Route
              path="host/:sessionId"
              element={
                <Suspense fallback={null}>
                  <HostQuiz />
                </Suspense>
              }
            />
          </Route>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="excos" element={<Excos />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            {/* Where the printed QR code lands. Its own page rather than the footer, because a poster has one
                job: show the socials and get out of the way. */}
            <Route path="follow" element={<Follow />} />
            <Route path="outlines" element={<Outlines />} />
            <Route path="curriculum" element={<Curriculum />} />
            <Route path="outlines/:level" element={<OutlineLevel />} />
            <Route path="outlines/:level/:semester" element={<OutlineCourses />} />
            <Route path="outlines/:level/:semester/:code" element={<OutlineDetail />} />
            <Route path="timetable" element={<Timetable />} />
            <Route path="timetable/:level" element={<TimetableLevel />} />
            <Route path="cgpa" element={<Cgpa />} />
            <Route path="events" element={<Events />} />
            <Route path="events/:id" element={<EventDetail />} />
            <Route path="calendar" element={<Calendar />} />
            {/* Static routes before the `:id` one; React Router ranks them, but keeping the order
                obvious means /merch/orders can never be read as an item called "orders". */}
            <Route path="merch" element={<Merch />} />
            <Route path="merch/orders" element={<MerchOrders />} />
            <Route path="merch/orders/:code" element={<MerchOrder />} />
            <Route path="merch/:id" element={<MerchItem />} />
            {/* Both public HOD Games routes render a redirect of their own when the kill switch is
                off, so the route can stay mounted and the flag is read in one place (the page). */}
            <Route path="hod-games" element={<HodGames />} />
            <Route path="hod-games/vote/:matchId" element={<HodVote />} />
            <Route path="hod-games/match/:matchId" element={<HodMatch />} />
            <Route path="hod-games/predict" element={<HodPredict />} />
            <Route path="hod-games/leaderboard" element={<HodLeaderboard />} />
            {/* These four must stay above the `:sport` route: React Router returns the first match, so
                `hod-games/stats` would otherwise open the Stats sport, not the Stats page. */}
            <Route path="hod-games/stats" element={<HodStats />} />
            <Route path="hod-games/teams" element={<HodTeams />} />
            <Route path="hod-games/players" element={<HodPlayers />} />
            <Route path="hod-games/awards" element={<HodAwards />} />
            <Route path="hod-games/hall-of-fame" element={<HodHallOfFame />} />
            <Route path="hod-games/unsubscribe" element={<HodUnsubscribe />} />
            <Route path="hod-games/:sport" element={<HodSport />} />
            <Route path="resources" element={<Resources />} />
            <Route path="resources/:level" element={<ResourceLevel />} />
            <Route path="resources/:level/:semester" element={<ResourceList />} />
            <Route path="news" element={<News />} />
            <Route path="news/:key" element={<NewsDetail />} />
            <Route path="opportunities" element={<Opportunities />} />
            <Route path="awards" element={<Awards />} />
            <Route path="quiz" element={<Quizzes />} />
            <Route path="forms" element={<Forms />} />
            <Route path="forms/:id" element={<FormDetail />} />
            {/* Signing in is pointless once you are signed in, so these three bounce a session that is
                already there. /reset-password is outside the guard on purpose — see GuestRoute. */}
            <Route element={<GuestRoute />}>
              <Route path="login" element={<Login />} />
              <Route path="signup" element={<Signup />} />
              <Route path="forgot-password" element={<ForgotPassword />} />
            </Route>
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="account" element={<Account />} />
            <Route element={<AdminRoute />}>
              <Route path="admin" element={<Admin />} />
              <Route element={<AdminLayout />}>
                <Route path="admin/analytics" element={<AdminAnalytics />} />
                <Route path="admin/home" element={<AdminHomeContent />} />
                <Route path="admin/links" element={<AdminSiteLinks />} />
                <Route path="admin/banners" element={<AdminPageBanners />} />
                <Route path="admin/news" element={<AdminNews />} />
                <Route path="admin/handbook" element={<AdminHandbook />} />
                <Route path="admin/opportunities" element={<AdminOpportunities />} />
                <Route path="admin/events" element={<AdminEvents />} />
                <Route path="admin/events/:id/gallery" element={<AdminEventGallery />} />
                <Route path="admin/resources" element={<AdminResources />} />
                <Route path="admin/excos" element={<AdminExcos />} />
                <Route path="admin/users" element={<AdminUsers />} />
                <Route path="admin/messages" element={<AdminMessages />} />
                <Route path="admin/system" element={<AdminSystem />} />
                <Route path="admin/security" element={<AdminSecurity />} />
                <Route path="admin/reviews" element={<AdminReviews />} />
                <Route path="admin/broadcasts" element={<FeatureGate flag="broadcasts" title="Broadcasts are paused"><AdminBroadcasts /></FeatureGate>} />
                <Route path="admin/email-templates" element={<AdminEmailTemplates />} />
                <Route path="admin/outlines" element={<AdminOutlines />} />
                <Route path="admin/submissions" element={<AdminSubmissions />} />
                <Route path="admin/timetables" element={<AdminTimetables />} />
                <Route path="admin/calendar" element={<AdminCalendar />} />
                <Route path="admin/merch" element={<AdminMerch />} />
                <Route path="admin/hod-games" element={<AdminHodGames />} />
                <Route path="admin/holidays" element={<AdminHolidays />} />
                <Route path="admin/forms" element={<AdminForms />} />
                <Route path="admin/forms/new" element={<AdminFormEditor />} />
                <Route path="admin/forms/:id/edit" element={<AdminFormEditor />} />
                <Route path="admin/forms/:id/responses" element={<AdminFormResponses />} />
                <Route path="admin/quizzes" element={<AdminQuizzes />} />
                <Route path="admin/quizzes/new" element={<AdminQuizEditor />} />
                <Route path="admin/quizzes/:id/edit" element={<AdminQuizEditor />} />
                <Route path="admin/quizzes/:id/studio" element={<AdminQuizStudio />} />
                <Route path="admin/quizzes/games/:sessionId" element={<AdminQuizReport />} />
                <Route path="admin/quizzes/battles" element={<AdminBattles />} />
                <Route path="admin/cbt" element={<AdminCbt />} />
                <Route path="admin/awards" element={<AdminAwards />} />
                <Route path="admin/awards/new" element={<AdminAwardSeason />} />
                <Route path="admin/awards/:seasonId/edit" element={<AdminAwardSeason />} />
                <Route path="admin/awards/:seasonId/categories/:categoryId/curate" element={<AdminAwardCurate />} />
                <Route path="admin/awards/:seasonId/results" element={<AdminAwardResults />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </MaintenanceGate>
    </ErrorBoundary>
  )
}
