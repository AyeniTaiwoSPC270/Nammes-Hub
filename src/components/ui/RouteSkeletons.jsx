// Loading shells for a route, kept together so the Suspense fallback and the guards that block while
// auth resolves draw the same shape. A page that renders nothing while it loads collapses the main
// column and lets the footer sit in the viewport, so every blocking state uses one of these instead.

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6" aria-busy="true" aria-label="Loading page">
      <div className="h-8 w-64 max-w-[60vw] animate-pulse rounded-sm bg-hairline" />
      <div className="mt-3 h-4 w-96 max-w-[80vw] animate-pulse rounded-sm bg-hairline" />
      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg border border-hairline bg-surface" />
        ))}
      </div>
    </div>
  )
}

export function RouteSkeleton() {
  return (
    <div>
      <div className="relative flex h-64 w-full items-center justify-center overflow-hidden bg-surface-low md:h-80">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-64 animate-pulse rounded-sm bg-hairline" />
          <div className="h-4 w-80 max-w-[80vw] animate-pulse rounded-sm bg-hairline" />
        </div>
      </div>
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-48 animate-pulse rounded-lg bg-hairline" />
          <div className="h-48 animate-pulse rounded-lg bg-hairline" />
          <div className="h-48 animate-pulse rounded-lg bg-hairline" />
        </div>
      </div>
    </div>
  )
}

// A form is one narrow column of questions with no banner, so it gets its own skeleton: the page
// layout above would be the wrong shape for it.
export function FormRouteSkeleton() {
  return (
    <div className="mx-auto max-w-[700px] px-5 py-12 sm:px-6" aria-busy="true" aria-label="Loading form">
      <div className="h-8 w-2/3 animate-pulse rounded-sm bg-hairline" />
      <div className="mt-3 h-4 w-full animate-pulse rounded-sm bg-hairline" />
      <div className="mt-6 flex flex-col gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg border border-hairline bg-surface p-5 shadow-sm">
            <div className="h-4 w-1/2 animate-pulse rounded-sm bg-hairline" />
            <div className="mt-3 h-10 w-full animate-pulse rounded-sm bg-hairline" />
          </div>
        ))}
      </div>
    </div>
  )
}

// The auth shell is its own shape: a forest panel beside a narrow form column. Neither of the two
// skeletons above has that silhouette, so the route would land as a visible jump between shapes.
export function AuthRouteSkeleton() {
  return (
    <div className="grid min-h-svh bg-paper lg:grid-cols-[44%_1fr]" aria-busy="true" aria-label="Loading">
      <div className="hidden bg-green-900 lg:block" />
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[380px]">
          <div className="h-3 w-24 animate-pulse rounded-sm bg-hairline" />
          <div className="mt-3 h-8 w-2/3 animate-pulse rounded-sm bg-hairline" />
          <div className="mt-6 h-11 w-full animate-pulse rounded-md bg-hairline" />
          <div className="mt-3 h-11 w-full animate-pulse rounded-md bg-hairline" />
          <div className="mt-4 h-11 w-full animate-pulse rounded-md bg-hairline" />
        </div>
      </div>
    </div>
  )
}
