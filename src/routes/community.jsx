import { lazyRetry } from '../lib/lazyRetry'

const Spotlight = lazyRetry(() => import('../features/spotlight/pages/Spotlight'))
const SpotlightDetail = lazyRetry(() => import('../features/spotlight/pages/SpotlightDetail'))
const SpotlightNominate = lazyRetry(() => import('../features/spotlight/pages/SpotlightNominate'))
const StoryUnsubscribe = lazyRetry(() => import('../features/spotlight/pages/StoryUnsubscribe'))
const Blog = lazyRetry(() => import('../features/blog/pages/Blog'))
const BlogPost = lazyRetry(() => import('../features/blog/pages/BlogPost'))
const BlogWrite = lazyRetry(() => import('../features/blog/pages/BlogWrite'))
const Events = lazyRetry(() => import('../pages/Events'))
const EventDetail = lazyRetry(() => import('../pages/EventDetail'))
const Calendar = lazyRetry(() => import('../features/calendar/pages/Calendar'))
const News = lazyRetry(() => import('../pages/News'))
const NewsDetail = lazyRetry(() => import('../pages/NewsDetail'))
const Opportunities = lazyRetry(() => import('../pages/Opportunities'))
const OpportunityDetail = lazyRetry(() => import('../pages/OpportunityDetail'))
const Awards = lazyRetry(() => import('../features/awards/pages/Awards'))
const HodGames = lazyRetry(() => import('../pages/HodGames'))
const HodVote = lazyRetry(() => import('../pages/HodVote'))
const HodPredict = lazyRetry(() => import('../pages/HodPredict'))
const HodLeaderboard = lazyRetry(() => import('../pages/HodLeaderboard'))
const HodSport = lazyRetry(() => import('../pages/HodSport'))
const HodMatch = lazyRetry(() => import('../pages/HodMatch'))
const HodStats = lazyRetry(() => import('../pages/HodStats'))
const HodTeams = lazyRetry(() => import('../pages/HodTeams'))
const HodPlayers = lazyRetry(() => import('../pages/HodPlayers'))
const HodAwards = lazyRetry(() => import('../pages/HodAwards'))
const HodHallOfFame = lazyRetry(() => import('../pages/HodHallOfFame'))
const HodUnsubscribe = lazyRetry(() => import('../pages/HodUnsubscribe'))

// Rendered inside Layout.
export const communityRoutes = [
  { path: 'events', element: <Events /> },
  { path: 'events/:id', element: <EventDetail /> },
  { path: 'calendar', element: <Calendar /> },
  // Both public HOD Games routes render a redirect of their own when the kill switch is
  // off, so the route can stay mounted and the flag is read in one place (the page).
  { path: 'hod-games', element: <HodGames /> },
  { path: 'hod-games/vote/:matchId', element: <HodVote /> },
  { path: 'hod-games/match/:matchId', element: <HodMatch /> },
  { path: 'hod-games/predict', element: <HodPredict /> },
  { path: 'hod-games/leaderboard', element: <HodLeaderboard /> },
  // These four must stay above the `:sport` route: React Router returns the first match, so
  // `hod-games/stats` would otherwise open the Stats sport, not the Stats page.
  { path: 'hod-games/stats', element: <HodStats /> },
  { path: 'hod-games/teams', element: <HodTeams /> },
  { path: 'hod-games/players', element: <HodPlayers /> },
  { path: 'hod-games/awards', element: <HodAwards /> },
  { path: 'hod-games/hall-of-fame', element: <HodHallOfFame /> },
  { path: 'hod-games/unsubscribe', element: <HodUnsubscribe /> },
  { path: 'hod-games/:sport', element: <HodSport /> },
  { path: 'news', element: <News /> },
  { path: 'news/:key', element: <NewsDetail /> },
  // Spotlight and Blog gate themselves (StoryGate). The fixed paths stay above the slug ones.
  { path: 'spotlight', element: <Spotlight /> },
  { path: 'spotlight/nominate', element: <SpotlightNominate /> },
  { path: 'spotlight/unsubscribe', element: <StoryUnsubscribe /> },
  { path: 'spotlight/:slug', element: <SpotlightDetail /> },
  { path: 'blog', element: <Blog /> },
  { path: 'blog/write', element: <BlogWrite /> },
  { path: 'blog/:slug', element: <BlogPost /> },
  { path: 'opportunities', element: <Opportunities /> },
  { path: 'opportunities/:id', element: <OpportunityDetail /> },
  { path: 'awards', element: <Awards /> },
]
