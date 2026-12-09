import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { completeOnboarding, useOwnProfileQuery } from '../data/profiles'
import { useOwnAdminRowQuery } from '../data/admins'
import { CAROUSEL_SLIDES, spotlightStepsFor } from './tourSteps'

const TourContext = createContext(undefined)

function seenKey(userId) {
  return `nammes_tour_seen_${userId}`
}

function hasSeenLocally(userId) {
  try {
    return Boolean(localStorage.getItem(seenKey(userId)))
  } catch {
    // Storage blocked: answer "already seen" so a browser that cannot remember the choice is not
    // walked through the tour on every page load. The server column is the real record anyway.
    return true
  }
}

export function TourProvider({ children }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const profileQuery = useOwnProfileQuery(user?.id)
  const adminQuery = useOwnAdminRowQuery(user?.id)

  const [phase, setPhase] = useState(null) // null | 'carousel' | 'spotlight'
  const [carouselIndex, setCarouselIndex] = useState(0)
  const [spotlightIndex, setSpotlightIndex] = useState(0)

  // One start per signed-in account. Without this, navigating from the page that opened the carousel
  // would reset the tour to slide one because `pathname` is an effect input.
  const startedFor = useRef(null)

  const steps = useMemo(() => spotlightStepsFor(Boolean(adminQuery.data)), [adminQuery.data])

  useEffect(() => {
    if (!user) {
      startedFor.current = null
      setPhase(null)
      return
    }
    // Never inside the admin area: an exec who lands directly on /admin gets the admin tour from the
    // public shell, not a spotlight over admin tabs that are not navbar targets.
    if (pathname.startsWith('/admin')) return
    if (profileQuery.isLoading) return

    const doneOnServer = profileQuery.data?.onboarding_step !== null && profileQuery.data?.onboarding_step !== undefined
    if (doneOnServer || hasSeenLocally(user.id)) {
      setPhase(null)
      return
    }

    if (startedFor.current === user.id) return
    startedFor.current = user.id
    setCarouselIndex(0)
    setSpotlightIndex(0)
    setPhase('carousel')
  }, [user, pathname, profileQuery.isLoading, profileQuery.data?.onboarding_step])

  const finish = useCallback(() => {
    if (user) {
      try {
        localStorage.setItem(seenKey(user.id), '1')
      } catch {
        // localStorage is a fast guard, not the record; the RPC below is.
      }
      // Fire-and-forget: a failed write must never keep the overlay on screen, and the next page load
      // would show the tour again only for an account whose server row still says null — which the
      // localStorage guard hides in this browser either way.
      completeOnboarding().catch(() => {})
    }
    setPhase(null)
  }, [user])

  const nextCarousel = useCallback(() => {
    setCarouselIndex((i) => {
      if (i >= CAROUSEL_SLIDES.length - 1) {
        setSpotlightIndex(0)
        setPhase('spotlight')
        return i
      }
      return i + 1
    })
  }, [])

  const backCarousel = useCallback(() => {
    setCarouselIndex((i) => Math.max(0, i - 1))
  }, [])

  const nextSpotlight = useCallback(() => {
    setSpotlightIndex((i) => {
      if (i >= steps.length - 1) {
        finish()
        return i
      }
      return i + 1
    })
  }, [finish, steps.length])

  const value = {
    phase,
    carouselIndex,
    carouselSlide: CAROUSEL_SLIDES[carouselIndex],
    carouselTotal: CAROUSEL_SLIDES.length,
    nextCarousel,
    backCarousel,
    spotlightIndex,
    spotlightStep: steps[Math.min(spotlightIndex, steps.length - 1)],
    spotlightTotal: steps.length,
    nextSpotlight,
    skip: finish,
    wantsMobileNavOpen: phase === 'spotlight',
  }

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>
}

export function useTour() {
  const context = useContext(TourContext)
  if (context === undefined) {
    throw new Error('useTour must be used within a TourProvider')
  }
  return context
}
