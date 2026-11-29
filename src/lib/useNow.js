import { useEffect, useState } from 'react'

/**
 * A ticking `Date.now()` for a live clock, or a single reading when `intervalMs` is 0.
 *
 * Only the surfaces that draw a running clock use this. Polling reads a fresh score every 15 seconds, which
 * is right for a scoreline and visibly wrong for a clock that would jump 15 seconds at a time.
 */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!intervalMs) return undefined
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}
