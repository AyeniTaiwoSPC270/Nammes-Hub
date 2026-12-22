import { Link } from 'react-router-dom'
import Button from '../ui/Button'
import { useFollow } from '../../data/storyCommunity'
import { useAuth } from '../../lib/AuthContext'
import { useToast } from '../../lib/ToastContext'

export default function FollowButton({ channel }) {
  const { user } = useAuth()
  const toast = useToast()
  const { following, toggle } = useFollow(channel, user?.id)

  if (!user) {
    return (
      <Link to="/login" className="text-sm font-semibold text-brand-orange hover:underline">
        Sign in to get new {channel === 'blog' ? 'posts' : 'spotlights'} by email
      </Link>
    )
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={toggle.isPending}
      onClick={() =>
        toggle.mutate(undefined, {
          onSuccess: () => toast.success(following ? 'Email alerts turned off.' : 'You will get an email when something new is published.'),
          onError: (error) => toast.error(error.message),
        })
      }
    >
      <span className="material-symbols-outlined text-base" aria-hidden="true">{following ? 'check' : 'mail'}</span>
      {following ? 'Following by email' : 'Follow by email'}
    </Button>
  )
}
