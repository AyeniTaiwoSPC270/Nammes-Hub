import { useEffect, useMemo, useState } from 'react'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import { useDeleteSponsorMutation, useSaveSponsorMutation } from '../../../../data/hod'
import { Notice, Panel, SaveState } from './HodAdminPanels'

const BLANK = { name: '', logo_url: '', link_url: '', sort: 0 }

export default function HodSponsorsBody({ bundle }) {
  const edition = bundle?.edition ?? null
  const sponsors = useMemo(() => bundle?.sponsors ?? [], [bundle])
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(BLANK)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const saveMutation = useSaveSponsorMutation()
  const deleteMutation = useDeleteSponsorMutation()

  const editing = sponsors.find((sponsor) => sponsor.id === editingId) ?? null
  const isEditing = editingId !== null

  useEffect(() => {
    setForm(
      editing
        ? {
            name: editing.name ?? '',
            logo_url: editing.logo_url ?? '',
            link_url: editing.link_url ?? '',
            sort: editing.sort ?? 0,
          }
        : BLANK,
    )
    setError('')
    setMessage('')
  }, [editingId, edition, sponsors, editing])

  if (!edition) return <Notice>Create the edition on the Edition tab first.</Notice>

  function setField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!form.name.trim()) {
      setError('Give the sponsor a name.')
      return
    }
    try {
      await saveMutation.mutateAsync({
        id: editing?.id ?? crypto.randomUUID(),
        edition_id: edition.id,
        name: form.name,
        logo_url: form.logo_url,
        link_url: form.link_url,
        sort: form.sort,
      })
      setMessage(editing ? 'Sponsor saved.' : 'Sponsor added.')
      setEditingId(null)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function handleDelete(sponsor) {
    if (!window.confirm(`Remove ${sponsor.name} from the sponsor strip?`)) return
    setError('')
    try {
      await deleteMutation.mutateAsync(sponsor.id)
      if (editingId === sponsor.id) setEditingId(null)
      setMessage('Sponsor removed.')
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={isEditing ? (editing ? `Edit ${editing.name}` : 'Add a sponsor') : 'Sponsors'}
        description="Logos are already hosted somewhere; this stores the https URL, not an upload."
        actions={
          isEditing ? null : (
            <Button size="sm" onClick={() => setEditingId('new')}>
              Add sponsor
            </Button>
          )
        }
      >
        {!isEditing ? (
          sponsors.length === 0 ? (
            <p className="text-sm text-ink-muted">No sponsors yet. The public page simply omits the strip.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {sponsors.map((sponsor) => (
                <li key={sponsor.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {sponsor.logo_url ? (
                      <img src={sponsor.logo_url} alt="" className="h-10 w-16 object-contain" loading="lazy" />
                    ) : (
                      <span className="flex h-10 w-16 items-center justify-center rounded-sm bg-surface-low text-xs text-ink-muted">
                        no logo
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-900">{sponsor.name}</div>
                      <div className="truncate text-sm text-ink-muted">{sponsor.link_url || 'No link'}</div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditingId(sponsor.id)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(sponsor)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <form onSubmit={handleSave} className="flex max-w-2xl flex-col gap-4">
            <FormField label="Name" value={form.name} onChange={(event) => setField('name', event.target.value)} required />
            <FormField
              label="Logo URL"
              type="url"
              value={form.logo_url}
              onChange={(event) => setField('logo_url', event.target.value)}
              placeholder="https://example.com/logo.png"
              helper="Must start with https://."
            />
            <FormField
              label="Link URL"
              type="url"
              value={form.link_url}
              onChange={(event) => setField('link_url', event.target.value)}
              placeholder="https://example.com"
            />
            <FormField
              label="Order"
              type="number"
              value={form.sort}
              onChange={(event) => setField('sort', event.target.value)}
            />
            <SaveState error={error} message={message} />
            <div className="flex gap-2">
              <Button type="submit" loading={saveMutation.isPending}>
                {editing ? 'Save sponsor' : 'Create sponsor'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Panel>

      {!isEditing && <SaveState error={error} message={message} />}
    </div>
  )
}
