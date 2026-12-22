import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Badge from '../../../components/ui/Badge'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import { setSubmissionStatus, useSubmissionsQuery } from '../../../data/storyCommunity'
import { saveSpotlight, useAllSpotlightsQuery } from '../../../data/spotlights'
import { useToast } from '../../../lib/ToastContext'
import { cleanLinks, spotlightFromSubmission } from '../../../../api/_lib/storyRules.js'
import { kindLabel, storyDate } from '../../../components/stories/storyFormat'

export default function AdminSpotlightSuggestions() {
  const query = useSubmissionsQuery()
  const spotlights = useAllSpotlightsQuery()
  const client = useQueryClient()
  const toast = useToast()
  const [, setParams] = useSearchParams()
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['spotlight_submissions'] })
    client.invalidateQueries({ queryKey: ['spotlights'] })
  }

  async function accept(item) {
    try {
      const saved = await saveSpotlight(
        { ...spotlightFromSubmission(item), status: 'draft' },
        { taken: (spotlights.data ?? []).map((row) => row.slug) },
      )
      await setSubmissionStatus(item.id, 'accepted')
      refresh()
      setParams({ tab: 'profiles', edit: saved.id })
    } catch (error) {
      toast.error(error.message)
    }
  }

  async function decline(item) {
    try {
      await setSubmissionStatus(item.id, 'declined')
      refresh()
    } catch (error) {
      toast.error(error.message)
    }
  }

  if (query.isError) return <ErrorState message="Couldn't load suggestions." onRetry={query.refetch} />
  if (!query.isLoading && !query.data?.length) return <EmptyState icon="inbox" title="No suggestions yet" />

  return (
    <ul className="flex flex-col gap-3">
      {(query.data ?? []).map((item) => (
        <li key={item.id} className="rounded-md border border-hairline bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-ink-900">{item.name}</p>
            <Badge tone={item.status === 'pending' ? 'new' : 'neutral'}>{item.status}</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            {item.type === 'self' ? 'Self-submission' : 'Nomination'} · {kindLabel(item.kind)} · {item.level_or_year} · {storyDate(item.created_at)}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm text-ink">{item.message}</p>
          {item.photo_url && <img src={item.photo_url} alt="" className="mt-2 h-28 rounded-md object-cover" />}
          {Object.values(cleanLinks(item.links)).map((link) => (
            <a key={link} href={link} target="_blank" rel="noopener noreferrer nofollow" className="mr-3 text-sm text-brand-orange underline">{link}</a>
          ))}
          {item.status === 'pending' && (
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => accept(item)}>Accept as draft</Button>
              <Button size="sm" variant="ghost" onClick={() => decline(item)}>Decline</Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
