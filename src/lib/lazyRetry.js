import { lazy } from 'react'
import { isStaleChunkError, recoverFromStaleBuild } from './appUpdate'

// Retries a failed dynamic import a couple of times before giving up, so a
// momentary network drop doesn't send the user to the "couldn't load" screen.
//
// A stale build is not that: after a deploy the old hashed chunk is gone from the server, so every
// retry hits the same 404 and the tab ends on the error screen. That case is handed to the recovery
// path on the first failure -- one reload onto the current build, with a cooldown so a genuinely
// broken chunk still shows the screen instead of looping.
export function lazyRetry(factory, retries = 2, delayMs = 800) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await factory()
      } catch (err) {
        if (isStaleChunkError(err) && recoverFromStaleBuild()) throw err
        if (attempt >= retries) throw err
        await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)))
      }
    }
  })
}
