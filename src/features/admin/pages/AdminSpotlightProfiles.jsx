import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Badge from '../../../components/ui/Badge'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import SocialCardButton from '../components/SocialCardButton'
import SpotlightEditor from '../components/SpotlightEditor'
import SpotlightFromAwards from '../components/SpotlightFromAwards'
import { deleteSpotlight, saveSpotlight, useAllSpotlightsQuery } from '../../../data/spotlights'
import { useToast } from '../../../lib/ToastContext'
import { kindLabel } from '../../../components/stories/storyFormat'

export default function AdminSpotlightProfiles() {
  const query = useAllSpotlightsQuery()
  const client = useQueryClient()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(null)
  const rows = query.data ?? []
  // `?edit=<id>` is how the Suggestions tab hands over the draft it has just made.
  const open = editing ?? rows.find((row) => row.id === params.get('edit')) ?? null
  const refresh = () => client.invalidateQueries({ queryKey: ['spotlights'] })
  const close = () => {
    setEditing(null)
    setParams({ tab: 'profiles' }, { replace: true })
  }

  if (query.isError && !query.data) return <ErrorState message="Couldn't load spotlights." onRetry={query.refetch} />

  if (open) {
    return (
      <SpotlightEditor
        key={open.id ?? 'new'}
        row={open.id ? open : null}
        onCancel={close}
        onSave={async (next) => {
          await saveSpotlight(next, { id: open.id, taken: rows.map((row) => row.slug) })
          await refresh()
          toast.success(next.status === 'published' ? 'Published.' : 'Saved.')
          close()
        }}
      />
    )
  }

  async function remove(row) {
    if (!window.confirm(`Delete “${row.name}”? Its comments and cheers go with it.`)) return
    try {
      await deleteSpotlight(row.id)
      refresh()
    } catch (error) {
      toast.error(error.message)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button onClick={() => setEditing({})}>New spotlight</Button>
        <SpotlightFromAwards existing={rows} onDone={refresh} />
      </div>
      {!query.isLoading && rows.length === 0 && <EmptyState className="mt-5" icon="groups" title="No spotlights yet" />}
      <ul className="mt-5 flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-surface p-4">
            <div>
              <p className="font-bold text-ink-900">{row.name}</p>
              <p className="text-sm text-ink-muted">{kindLabel(row.kind)} · {row.headline}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={row.status === 'published' ? 'updated' : 'neutral'}>{row.status}</Badge>
              <Link to={`/spotlight/${row.slug}`} className="text-sm font-semibold text-brand-orange hover:underline">View</Link>
              <SocialCardButton type="spotlight" row={row} />
              <button type="button" className="text-sm font-semibold text-ink-900" onClick={() => setEditing(row)}>Edit</button>
              <button type="button" className="text-sm font-semibold text-danger" onClick={() => remove(row)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
