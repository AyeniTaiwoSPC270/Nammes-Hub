import { Link, useLocation } from 'react-router-dom'
import Button from '../components/ui/Button'
import Reveal from '../components/ui/Reveal'

export default function NotFound() {
  const { pathname } = useLocation()

  return (
    <div className="flex items-center justify-center px-5 py-20">
      <Reveal className="max-w-2xl w-full rounded-lg border border-hairline bg-surface shadow-md p-10 sm:p-14 text-center flex flex-col items-center">
        <span className="material-symbols-outlined text-brand text-6xl mb-4" aria-hidden="true">error_outline</span>
        <h1 className="text-3xl sm:text-4xl font-bold text-ink-900 mb-3">That page isn&rsquo;t here</h1>
        <p className="text-lg text-ink-muted mb-8 max-w-md">
          The link may be old, or the page may have moved. Outlines and the homepage are the two
          places almost everything starts from.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="no-underline">
            <Button variant="primary">Back to home</Button>
          </Link>
          <Link to="/outlines" className="no-underline">
            <Button variant="secondary">Browse outlines</Button>
          </Link>
        </div>
        <Link
          to={`/contact?about=${encodeURIComponent(pathname)}`}
          className="mt-6 text-sm font-semibold text-ink-muted no-underline hover:text-brand"
        >
          Report this link
        </Link>
      </Reveal>
    </div>
  )
}
