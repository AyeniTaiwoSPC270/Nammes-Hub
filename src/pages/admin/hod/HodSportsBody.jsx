import { useEffect, useMemo, useState } from 'react'
import Button from '../../../components/ui/Button'
import FormField from '../../../components/ui/FormField'
import { describeFormat } from '../../../../api/_lib/hodFormat.js'
import { hodSlug, useDeleteSportMutation, useSaveSportMutation } from '../../../data/hod'
import { DEFAULT_SPORT_ICON, HOD_SPORT_ICONS } from '../../../lib/hodSportIcons'
import { Notice, Panel, SaveState, Segmented } from './HodAdminPanels'

const KIND_OPTIONS = [
  { value: 'group_knockout', label: 'Group + knockout' },
  { value: 'league', label: 'League' },
  { value: 'placing', label: 'Placing only' },
]

function blankForm(sport) {
  if (!sport) {
    return {
      name: '',
      icon: DEFAULT_SPORT_ICON,
      kind: 'group_knockout',
      qualifiers: 4,
      third_place: true,
      sort: 0,
      clock_periods: 0,
      clock_minutes: 0,
    }
  }
  const format = sport.format || {}
  return {
    name: sport.name ?? '',
    icon: sport.icon ?? DEFAULT_SPORT_ICON,
    kind: format.kind ?? 'group_knockout',
    qualifiers: format.qualifiers ?? 4,
    third_place: format.third_place ?? true,
    sort: sport.sort ?? 0,
    clock_periods: sport.clock_periods ?? 0,
    clock_minutes: sport.clock_minutes ?? 0,
  }
}

export default function HodSportsBody({ bundle }) {
  const edition = bundle?.edition ?? null
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const teams = bundle?.teams ?? []

  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(() => blankForm(null))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const saveMutation = useSaveSportMutation()
  const deleteMutation = useDeleteSportMutation()

  const editing = sports.find((sport) => sport.id === editingId) ?? null
  const isEditing = editingId !== null

  useEffect(() => {
    setForm(blankForm(sports.find((sport) => sport.id === editingId) ?? null))
    setError('')
    setMessage('')
  }, [editingId, edition, sports])

  if (!edition) {
    return <Notice>Create the edition on the Edition tab before adding sports.</Notice>
  }

  function startNew() {
    setEditingId('new')
    setForm(blankForm(null))
  }

  function setField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const name = form.name.trim()
    if (!name) {
      setError('Give the sport a name.')
      return
    }
    const format =
      form.kind === 'group_knockout'
        ? { kind: 'group_knockout', qualifiers: Number(form.qualifiers) || 0, third_place: Boolean(form.third_place) }
        : { kind: form.kind }

    try {
      await saveMutation.mutateAsync({
        id: editing?.id ?? crypto.randomUUID(),
        edition_id: edition.id,
        name,
        slug: editing?.slug || hodSlug(name),
        icon: form.icon,
        sort: Number(form.sort) || 0,
        format,
        clock_periods: Number(form.clock_periods) || 0,
        clock_minutes: Number(form.clock_minutes) || 0,
      })
      setMessage(editing ? 'Sport saved.' : 'Sport added. Set up its squads next.')
      setEditingId(null)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function handleDelete(sport) {
    if (!window.confirm(`Delete ${sport.name}? Its squads and fixtures go with it.`)) return
    setError('')
    setMessage('')
    try {
      await deleteMutation.mutateAsync(sport.id)
      if (editingId === sport.id) setEditingId(null)
      setMessage('Sport deleted.')
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={isEditing ? (editing ? `Edit ${editing.name}` : 'Add a sport') : 'Sports'}
        description="A sport is the unit. “Athletics — 100m” and “Athletics — relay” are two rows."
        actions={
          isEditing ? null : (
            <Button size="sm" onClick={startNew}>
              Add sport
            </Button>
          )
        }
      >
        {!isEditing ? (
          sports.length === 0 ? (
            <p className="text-sm text-ink-muted">No sports yet. Add the first one.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {sports.map((sport) => {
                const sportTeams = teams.filter((team) => team.sport_id === sport.id)
                return (
                  <li key={sport.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-low text-brand">
                        <span className="material-symbols-outlined" aria-hidden="true">
                          {sport.icon || 'trophy'}
                        </span>
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-ink-900">{sport.name}</div>
                        <div className="truncate text-sm text-ink-muted">
                          {describeFormat(sport.format, sportTeams)} · {sportTeams.length} teams
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setEditingId(sport.id)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(sport)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )
        ) : (
          <form onSubmit={handleSave} className="flex max-w-3xl flex-col gap-4">
            <FormField
              label="Sport name"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="Football"
              required
            />

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Icon</span>
              <div className="flex flex-wrap gap-2">
                {HOD_SPORT_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    aria-label={icon.replace(/_/g, ' ')}
                    aria-pressed={form.icon === icon}
                    onClick={() => setField('icon', icon)}
                    className={[
                      'flex h-11 w-11 items-center justify-center rounded-md border transition-colors',
                      form.icon === icon
                        ? 'border-brand bg-surface-low text-brand'
                        : 'border-hairline bg-surface text-ink-muted hover:text-ink-900',
                    ].join(' ')}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">
                      {icon}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <Segmented
              label="Format"
              value={form.kind}
              onChange={(value) => setField('kind', value)}
              options={KIND_OPTIONS}
            />

            {form.kind === 'group_knockout' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Qualifiers from the group"
                  type="number"
                  value={form.qualifiers}
                  onChange={(event) => setField('qualifiers', event.target.value)}
                  helper="Seeded levels are added to this. The total must be 2, 4 or 8."
                />
                <label className="flex items-center gap-2 self-end pb-3 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={form.third_place}
                    onChange={(event) => setField('third_place', event.target.checked)}
                    className="h-5 w-5 rounded-sm border-hairline text-brand"
                  />
                  Play a third-place match
                </label>
              </div>
            )}

            {form.kind === 'placing' && (
              <Notice>
                A placing sport has no fixtures. Record its finishing order on the Squads tab once results are in.
              </Notice>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Clock periods"
                type="number"
                value={form.clock_periods}
                onChange={(event) => setField('clock_periods', event.target.value)}
                helper="0 = not timed (volleyball, chess). Football 2, basketball 4."
              />
              <FormField
                label="Minutes per period"
                type="number"
                value={form.clock_minutes}
                onChange={(event) => setField('clock_minutes', event.target.value)}
                helper="Football 45, basketball 10. Ignored when the period count is 0."
              />
            </div>

            <FormField
              label="Order"
              type="number"
              value={form.sort}
              onChange={(event) => setField('sort', event.target.value)}
              helper="Lower numbers appear first on the public page."
            />

            <SaveState error={error} message={message} />
            <div className="flex gap-2">
              <Button type="submit" loading={saveMutation.isPending}>
                {editing?.id ? 'Save sport' : 'Create sport'}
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
