import { Suspense, useEffect } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Navbar from './Navbar'
import { HolidayBanner } from './site/HolidayDecor'
import HolidayBackground from './site/HolidayBackground'
import { useHolidayPageBackground } from '../lib/useHolidayPageBackground'
import Footer from './Footer'
import WelcomeCarousel from './tour/WelcomeCarousel'
import SpotlightOverlay from './tour/SpotlightOverlay'
import { useChrome, isAuthPath, isChromeFreePath, resolveChrome } from '../lib/ChromeContext'
import { AuthRouteSkeleton, FormRouteSkeleton, RouteSkeleton } from './ui/RouteSkeletons'

export default function Layout() {
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const outlet = useOutlet()
  const { decision } = useChrome()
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
      {holidayBg && <HolidayBackground />}
      {!bare && <Navbar />}
      {/* The holiday greeting sits under the navbar exactly as the spec places it — this is why it is
          rendered here and not by the provider, which wraps routes that have no navbar. */}
      {!bare && <HolidayBanner />}
      <main className="flex-1">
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
