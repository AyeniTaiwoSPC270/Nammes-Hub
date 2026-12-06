import { useFeatureFlag } from '../data/featureFlags'

// Wraps a feature's entry point. When the owner flips the flag off, the route shows a plain notice instead
// of the feature; when the flag is on (or unreadable) the children render unchanged.
export default function FeatureGate({ flag, title = 'Temporarily unavailable', children }) {
  const enabled = useFeatureFlag(flag)
  if (enabled) return children
  return (
    <section className="mx-auto max-w-2xl px-4 py-16">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-orange">Maintenance</p>
      <h1 className="mt-2 text-2xl font-semibold text-ink-900">{title}</h1>
      <p className="mt-3 text-ink-muted">
        This part of the Hub has been paused while we fix something. Please try again shortly, or contact the
        department if it is urgent.
      </p>
    </section>
  )
}
