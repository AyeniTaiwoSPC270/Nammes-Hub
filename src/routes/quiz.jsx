import { lazyRetry } from '../lib/lazyRetry'
import AdminRoute from '../components/AdminRoute'
import FeatureGate from '../components/FeatureGate'
import { page } from './page'

const HostQuiz = lazyRetry(() => import('../features/quiz/pages/HostQuiz'))
const PlayQuiz = lazyRetry(() => import('../features/quiz/pages/PlayQuiz'))
const PlayLow = lazyRetry(() => import('../features/quiz/pages/PlayLow'))
const PlayHistory = lazyRetry(() => import('../features/quiz/pages/PlayHistory'))
const PlayOpen = lazyRetry(() => import('../features/quiz/pages/PlayOpen'))
const PlayPractice = lazyRetry(() => import('../features/quiz/pages/PlayPractice'))
const PlayBattle = lazyRetry(() => import('../features/quiz/pages/PlayBattle'))
const PracticeList = lazyRetry(() => import('../features/quiz/pages/PracticeList'))
const MakeQuiz = lazyRetry(() => import('../features/quiz/pages/MakeQuiz'))
const CustomSet = lazyRetry(() => import('../features/quiz/pages/CustomSet'))

// Full-screen quiz pages: no site header or footer, so they suit a projector and a phone.
export const quizRoutes = [
  { path: 'play', element: page(PlayQuiz) },
  // The light client. Its own page rather than a mode of /play on purpose: sharing a component is how the
  // look system gets back in, and the whole point is that it is not here.
  { path: 'play/low', element: page(PlayLow) },
  // The games this phone has played. No token, no query parameters and no game running.
  { path: 'play/history', element: page(PlayHistory) },
  // The rooms nobody needs a code for. Beside /play rather than on it: /play answers "what is the code".
  { path: 'play/open', element: page(PlayOpen) },
  ...['battle', 'battle/:code'].map((path) => ({
    path,
    element: (
      <FeatureGate flag="battles_enabled" title="Battles are paused">
        {page(PlayBattle)}
      </FeatureGate>
    ),
  })),
  { path: 'make', element: page(MakeQuiz) },
  { path: 'set/:code', element: page(CustomSet) },
  { path: 'practice', element: page(PracticeList) },
  { path: 'practice/:quizId', element: page(PlayPractice) },
  // The projector. Guarded but outside Layout: a host screen has no reader chrome.
  { element: <AdminRoute />, children: [{ path: 'host/:sessionId', element: page(HostQuiz) }] },
]
