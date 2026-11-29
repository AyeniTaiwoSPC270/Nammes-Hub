import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 2800

/**
 * Which side just scored, for a couple of seconds — or null.
 *
 * The page polls a live match every 15 seconds, so this compares the score it last rendered with the one it
 * has now. Nothing is animated on mount and nothing on a newly finalised match: a goal flash belongs to a
 * score that changed while the visitor was watching, not to a page opening on a finished game.
 */
export function useScoreFlash(match) {
  const [flash, setFlash] = useState(null)
  const id = match?.id ?? null
  const home = match?.home_score ?? null
  const away = match?.away_score ?? null
  const status = match?.status ?? null
  const previous = useRef({ id, home, away })
  const timer = useRef(null)

  useEffect(() => {
    if (id == null) return undefined
    const before = previous.current
    previous.current = { id, home, away }

    if (before.id !== id) return undefined
    if (status !== 'live') return undefined
    if (home == null || away == null || before.home == null || before.away == null) return undefined

    const side = home > before.home ? 'home' : away > before.away ? 'away' : null
    if (!side) return undefined

    setFlash(side)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlash(null), HOLD_MS)
    return undefined
  }, [id, home, away, status])

  // The unmount path: a card scrolled out of view must not leave a timer writing state on a gone component.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  return flash
}
