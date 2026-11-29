import { Navigate, useParams } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import PotmVote from '../components/hod/PotmVote'
import { BackLink } from '../components/hod/HodPrimitives'
import { useHodFanFlag, useVotePageQuery } from '../data/hodFan'

/** The ballot is a whole page rather than a row action: it is shared as its own link in a group chat. */
export default function HodVote() {
  const { matchId } = useParams()
  const enabled = useHodFanFlag()
  const query = useVotePageQuery(matchId)

  if (!enabled) return <Navigate to="/hod-games" replace />

  return (
    <div className="mx-auto max-w-[720px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <div className="mt-4">
        {query.isLoading ? (
          <SkeletonCard />
        ) : query.isError ? (
          <ErrorState message="This ballot could not be loaded." onRetry={query.refetch} />
        ) : !query.data ? (
          <EmptyState
            icon="how_to_vote"
            title="No such match"
            description="It may have been removed from this edition."
          />
        ) : (
          <PotmVote page={query.data} />
        )}
      </div>
    </div>
  )
}
