import { Suspense, useEffect } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Navbar from './Navbar'
import OfflineBanner from './OfflineBanner'
import { HolidayBanner } from './site/HolidayDecor'
import HolidayBackground from './site/HolidayBackground'
import { useHolidayPageBackground } from '../lib/useHolidayPageBackground'
import Footer from './Footer'
import WelcomeCarousel from './tour/WelcomeCarousel'
import SpotlightOverlay from './tour/SpotlightOverlay'
import { useChrome, isAuthPath, isChromeFreePath, resolveChrome } from '../lib/ChromeContext'
import { AuthRouteSkeleton, FormRouteSkeleton, RouteSkeleton } from './ui/RouteSkeletons'
import { trackFunnel } from '../lib/funnelTracker'

export default function Layout() {
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const outlet = useOutlet()
  const { decision } = useChrome()

  // Once per session: the tracker itself holds the gate, so a Layout remount is not a new visit.
  useEffect(() => {
    trackFunnel('hub_view')
  }, [])
  const chromeFree = isChromeFreePath(location.pathname)
  // When a live holiday paints the page background, the layer fills the role this wrapper's bg-paper
  // holds — the wrapper drops it or the layer behind it could never show.
  const holidayBg = useHolidayPageBackground()

  // The page answers for itself where it can; until it has, a route that may go bare starts bare so
  // the navbar never paints and then vanishes while the page decides.
  const bare = resolveChrome({ pathname: location.pathname, decision })

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className={`min-h-svh flex flex-col${holidayBg ? '' : ' bg-paper'}`}>
      {/* First focusable thing on every page: a keyboard reader should not have to tab the whole nav
          to reach the content. Hidden until focused, styled by .skip-link in index.css. */}
      <a href="#main" className="skip-link">Skip to content</a>
      {holidayBg && <HolidayBackground />}
      {!bare && <Navbar />}
      {!bare && <OfflineBanner />}
      {/* The holiday greeting sits under the navbar exactly as the spec places it — this is why it is
          rendered here and not by the provider, which wraps routes that have no navbar. */}
      {!bare && <HolidayBanner />}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <Suspense
              fallback={
                isAuthPath(location.pathname) ? <AuthRouteSkeleton /> : chromeFree ? <FormRouteSkeleton /> : <RouteSkeleton />
              }
            >
              {outlet}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      {!bare && <Footer />}
      <WelcomeCarousel />
      <SpotlightOverlay />
    </div>
  )
}
