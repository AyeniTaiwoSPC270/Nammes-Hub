import { Suspense } from 'react'

// Every full-screen route (the quiz client, CBT, the projector) sits outside Layout, and Layout is
// where the skeleton Suspense lives. Each of those routes therefore brings its own silent boundary,
// which is the `fallback={null}` they were all written with before the registry existed.
export function page(Component) {
  return (
    <Suspense fallback={null}>
      <Component />
    </Suspense>
  )
}
