import { useStoryFlag } from '../../data/storyFlags'
import { useOwnAdminRowQuery } from '../../data/admins'
import { useAuth } from '../../lib/AuthContext'
import EmptyState from '../ui/EmptyState'

/**
 * Spotlight and Blog are built and checked before the public sees them: with the switch off, an admin still
 * gets the page (with a note saying nobody else does), and everyone else gets a plain "not open yet".
 */
export default function StoryGate({ flag, title, children }) {
  const { enabled, ready } = useStoryFlag(flag)
  const { user } = useAuth()
  const admin = useOwnAdminRowQuery(user?.id)

  if (!ready) return <div className="min-h-64" />
  if (enabled) return children
  if (admin.data) {
    return (
      <>
        <p className="bg-orange-100 px-4 py-2 text-center text-sm font-semibold text-orange-600">
          {title} is switched off. Only admins can see this page.
        </p>
        {children}
      </>
    )
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <EmptyState icon="schedule" title={`${title} is not open yet`} description="Check back soon." action={{ label: 'Go home', to: '/' }} />
    </div>
  )
}
