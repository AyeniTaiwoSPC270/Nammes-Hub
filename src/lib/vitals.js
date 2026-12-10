import { reportEvent } from './errorTracking'
import { routeTemplate } from './vitalsRoutes'

// Real-user Core Web Vitals, reported to the Sentry project that already exists.
//
// Production only: a localhost LCP measures a developer's laptop and an HMR reload, and mixing those into a p75 makes
// the number meaningless. The module is imported dynamically for the same reason — `web-vitals` is ~2 kB that a
// returning student should never wait for.
let started = false

export async function startVitals() {
  if (started || !import.meta.env.PROD) return
  started = true

  let lib
  try {
    lib = await import('web-vitals')
  } catch {
    // An analytics library that failed to load must not produce an error of its own.
    return
  }

  const send = (metric) => {
    reportEvent({
      message: `web-vital ${metric.name}`,
      level: 'info',
      tags: {
        metric: metric.name,
        // `good` / `needs-improvement` / `poor`, as the library defines them — thresholding here would be a second
        // copy of the same judgement.
        rating: metric.rating,
        route: routeTemplate(window.location.pathname),
      },
      measurements: {
        [metric.name]: { value: metric.value, unit: metric.name === 'CLS' ? 'none' : 'millisecond' },
      },
      // The event is about a page, not a session; without this Sentry fans every vital into one issue per user.
      fingerprint: ['web-vital', metric.name],
    })
  }

  lib.onLCP(send)
  lib.onINP(send)
  lib.onCLS(send)
  lib.onTTFB(send)
}
