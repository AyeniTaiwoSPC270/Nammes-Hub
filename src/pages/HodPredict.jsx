import { Navigate } from 'react-router-dom'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import { SkeletonCard } from '../components/ui/Skeleton'
import PredictionBoard from '../components/hod/PredictionBoard'
import { BackLink, SectionHeading } from '../components/hod/HodPrimitives'
import { useHodEditionQuery } from '../data/hod'
import { useHodFanFlag, usePredictPageQuery } from '../data/hodFan'

export default function HodPredict() {
  const enabled = useHodFanFlag()
  const editionQuery = useHodEditionQuery()
  const editionId = editionQuery.data?.edition?.id ?? null
  const query = usePredictPageQuery(editionId)

  if (!enabled) return <Navigate to="/hod-games" replace />

  const loading = editionQuery.isLoading || (editionId && query.isLoading)

  return (
    <div className="mx-auto max-w-[880px] px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/hod-games">HOD Games</BackLink>

      <div className="mt-4">
        <SectionHeading
          title="Score prediction league"
          note="Call the scoreline before the start. Exact score 5 points, correct result 2."
        />
      </div>

      {loading ? (
        <SkeletonCard />
      ) : editionQuery.isError ? (
        <ErrorState message="The edition could not be loaded." onRetry={editionQuery.refetch} />
      ) : !editionId ? (
        <EmptyState
          icon="how_to_vote"
          title="No edition yet"
          description="Predictions open when the next HOD Games edition is published."
        />
      ) : query.isError ? (
        <ErrorState message="The prediction card could not be loaded." onRetry={query.refetch} />
      ) : (
        <PredictionBoard data={query.data} />
      )}
    </div>
  )
}
