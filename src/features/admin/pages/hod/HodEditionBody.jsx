import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import {
  hodSlug,
  useDeleteEditionMutation,
  useHodFlag,
  useMakeEditionCurrentMutation,
  useSaveEditionMutation,
} from '../../../../data/hod'
import { sanitizePlacementPoints } from '../../../../../api/_lib/hodStandings.js'
import { Notice, Panel, SaveState } from './HodAdminPanels'

function blankEdition() {
  return {
    name: '',
    slug: '',
    tagline: '',
    starts_on: '',
    ends_on: '',
    points: { 1: 5, 2: 3, 3: 1 },
  }
}

function fromEdition(edition) {
  if (!edition) return blankEdition()
  const points = sanitizePlacementPoints(edition.placement_points)
  return {
    name: edition.name ?? '',
    slug: edition.slug ?? '',
    tagline: edition.tagline ?? '',
    starts_on: edition.starts_on ?? '',
    ends_on: edition.ends_on ?? '',
    points: { 1: points[1], 2: points[2], 3: points[3] },
  }
}

export default function HodEditionBody({ bundle, onSelectEdition }) {
  const edition = bundle?.edition ?? null
  const [form, setForm] = useState(() => fromEdition(edition))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const saveMutation = useSaveEditionMutation()
  const currentMutation = useMakeEditionCurrentMutation()
  const deleteMutation = useDeleteEditionMutation()
  const enabled = useHodFlag()

  useEffect(() => {
    setForm(fromEdition(edition))
    setError('')
    setMessage('')
  }, [edition])

  function setField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  function setPoints(place, value) {
    setForm((previous) => ({ ...previous, points: { ...previous.points, [place]: value } }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const name = form.name.trim()
    if (!name) {
      setError('Give the edition a name.')
      return
    }
    if (form.starts_on && form.ends_on && form.ends_on < form.starts_on) {
      setError('The last day cannot be before the first day.')
      return
    }
    const id = edition?.id ?? crypto.randomUUID()
    try {
      await saveMutation.mutateAsync({
        id,
        name,
        slug: form.slug || hodSlug(name),
        tagline: form.tagline,
        starts_on: form.starts_on || null,
        ends_on: form.ends_on || null,
        placement_points: form.points,
      })
      setMessage(edition ? 'Edition saved.' : 'Edition created. Add its sports next.')
      if (!edition) onSelectEdition(id)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function handleMakeCurrent() {
    setError('')
    setMessage('')
    try {
      await currentMutation.mutateAsync(edition.id)
      setMessage('This is now the edition the public page shows.')
    } catch (currentError) {
      setError(currentError.message)
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete ${edition.name}? Its sports, squads, fixtures and sponsors go with it.`)) return
    setError('')
    setMessage('')
    try {
      await deleteMutation.mutateAsync(edition.id)
      onSelectEdition(null)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {enabled === false && (
        <Notice tone="warning">
          The public page is hidden until you switch HOD Games on in{' '}
          <Link to="/admin/system" className="font-semibold underline">
            System
          </Link>
          .
        </Notice>
      )}

      <Panel
        title={edition ? 'Edition details' : 'Create the edition'}
        description="Dates are calendar days. Match times are entered per fixture."
        actions={
          edition && (
            <div className="flex flex-wrap gap-2">
              {!edition.is_current && (
                <Button size="sm" variant="secondary" onClick={handleMakeCurrent} loading={currentMutation.isPending}>
                  Make current
                </Button>
              )}
              <Button size="sm" variant="destructive" onClick={handleDelete} loading={deleteMutation.isPending}>
                Delete
              </Button>
            </div>
          )
        }
      >
        <form onSubmit={handleSave} className="flex max-w-3xl flex-col gap-4">
          <FormField
            label="Name"
            value={form.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="NAMMES HOD Games 2026"
            required
          />
          <FormField
            label="Slug"
            value={form.slug}
            onChange={(event) => setField('slug', event.target.value)}
            helper={form.slug ? `/hod-games/${hodSlug(form.slug)}` : 'Leave blank to build it from the name.'}
          />
          <FormField
            label="Tagline"
            value={form.tagline}
            onChange={(event) => setField('tagline', event.target.value)}
            placeholder="Five levels. Eight sports. One cup."
            maxLength={160}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First day" type="date" value={form.starts_on} onChange={(event) => setField('starts_on', event.target.value)} />
            <FormField label="Last day" type="date" value={form.ends_on} onChange={(event) => setField('ends_on', event.target.value)} />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">
              Points per placement
            </legend>
            <p className="text-xs text-ink-muted">
              The overall table sums these across every sport. A level with no placing scores nothing.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[1, 2, 3].map((place) => (
                <FormField
                  key={place}
                  label={`${place}${place === 1 ? 'st' : place === 2 ? 'nd' : 'rd'} place`}
                  type="number"
                  value={form.points[place]}
                  onChange={(event) => setPoints(place, event.target.value)}
                />
              ))}
            </div>
          </fieldset>

          <SaveState error={error} message={message} />
          <div>
            <Button type="submit" loading={saveMutation.isPending}>
              {edition ? 'Save edition' : 'Create edition'}
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  )
}
