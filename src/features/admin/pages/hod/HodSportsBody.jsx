import { useEffect, useMemo, useState } from 'react'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import { describeFormat } from '../../../../../api/_lib/hodFormat.js'
import { hodSlug, useDeleteSportMutation, useSaveSportMutation } from '../../../../data/hod'
import { cleanPredictionKind, defaultPredictionKind } from '../../../../../api/_lib/hodFan.js'
import {
  PRESETS,
  PRESET_SLUGS,
  cleanPreset,
  cleanRepresentatives,
  defaultRepresentatives,
  presetClock,
  presetFor,
  representativeLabel,
} from '../../../../../api/_lib/hodPresets.js'
import { DEFAULT_SPORT_ICON, HOD_SPORT_ICONS } from '../../../../lib/hodSportIcons'
import { useOwnAdminRowQuery } from '../../../../data/admins'
import { useAuth } from '../../../../lib/AuthContext'
import { Notice, Panel, SaveState, Segmented } from './HodAdminPanels'

const KIND_OPTIONS = [
  { value: 'group_knockout', label: 'Group + knockout' },
  { value: 'league', label: 'League' },
  { value: 'placing', label: 'Placing only' },
]

const PREDICTION_OPTIONS = [
  { value: 'score', label: 'Scoreline' },
  { value: 'outcome', label: 'Win / draw / lose' },
  { value: 'winner', label: 'Winner only' },
]

const PREDICTION_HELP = {
  score: 'Fans predict the score. The right result with the wrong score still scores, 1 point.',
  outcome: 'Fans pick the winner or a draw. The right pick is 3 points; there is no partial credit.',
  winner: 'Fans pick a winner, with no draw button. The right pick is 3 points.',
}

function blankForm(sport) {
  if (!sport) {
    return {
      name: '',
      preset: 'football',
      icon: DEFAULT_SPORT_ICON,
      kind: 'group_knockout',
      qualifiers: 4,
      third_place: true,
      sort: 0,
      clock_periods: 0,
      clock_minutes: 0,
      prediction_kind: 'score',
      representatives: defaultRepresentatives('football'),
      board_games: false,
    }
  }
  const format = sport.format || {}
  return {
    name: sport.name ?? '',
    preset: cleanPreset(sport.preset),
    icon: sport.icon ?? DEFAULT_SPORT_ICON,
    kind: format.kind ?? 'group_knockout',
    qualifiers: format.qualifiers ?? 4,
    third_place: format.third_place ?? true,
    sort: sport.sort ?? 0,
    clock_periods: sport.clock_periods ?? 0,
    clock_minutes: sport.clock_minutes ?? 0,
    prediction_kind: cleanPredictionKind(sport.prediction_kind),
    representatives: cleanRepresentatives(sport.representatives, defaultRepresentatives(sport.preset)),
    board_games: Boolean(sport.board_games),
  }
}

export default function HodSportsBody({ bundle }) {
  const { user } = useAuth()
  const isOwner = Boolean(useOwnAdminRowQuery(user?.id).data?.is_owner)
  const edition = bundle?.edition ?? null
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const teams = bundle?.teams ?? []

  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(() => blankForm(null))
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  // A new sport's shape follows its name until the admin picks one, so typing "Chess" offers win/draw/lose
  // without silently overriding a choice they already made.
  const [predictionTouched, setPredictionTouched] = useState(false)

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
    setPredictionTouched(false)
  }

  function setField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  function setName(value) {
    setForm((previous) => ({
      ...previous,
      name: value,
      prediction_kind:
        !editing && !predictionTouched ? defaultPredictionKind(hodSlug(value)) : previous.prediction_kind,
    }))
  }

  /**
   * A new sport takes its shape from the preset: icon, prediction card and clock. An existing sport only
   * changes the preset — rewriting its clock under a live edition would move a match's periods mid-game.
   */
  function setPreset(slug) {
    const preset = presetFor(slug)
    setPredictionTouched(true)
    setForm((previous) => ({
      ...previous,
      preset: preset.slug,
      icon: editing ? previous.icon : preset.icon,
      prediction_kind: editing ? previous.prediction_kind : preset.prediction,
      // The count follows the preset only on a new sport: changing the preset on a live sport must not quietly
      // reseat a level the admin already set.
      ...(editing ? {} : { representatives: defaultRepresentatives(slug) }),
      ...(editing ? {} : { clock_periods: presetClock(slug).periods, clock_minutes: presetClock(slug).minutes }),
    }))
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
        preset: cleanPreset(form.preset),
        icon: form.icon,
        sort: Number(form.sort) || 0,
        format,
        clock_periods: Number(form.clock_periods) || 0,
        clock_minutes: Number(form.clock_minutes) || 0,
        prediction_kind: cleanPredictionKind(form.prediction_kind),
        representatives: cleanRepresentatives(form.representatives, defaultRepresentatives(form.preset)),
        board_games: Boolean(form.board_games),
        // Sports are content: a non-owner admin's change goes through the owner's queue.
        review: isOwner ? null : editing?.id ? 'update' : 'insert',
      })
      setMessage(
        isOwner
          ? editing
            ? 'Sport saved.'
            : 'Sport added. Set up its squads next.'
          : 'Sport change submitted for review.',
      )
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
                          {presetFor(sport.preset).label} · {describeFormat(sport.format, sportTeams)} ·{' '}
                          {sportTeams.length} teams ·{' '}
                          {PREDICTION_OPTIONS.find(
                            (option) => option.value === cleanPredictionKind(sport.prediction_kind),
                          )?.label ?? 'Scoreline'}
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
              onChange={(event) => setName(event.target.value)}
              placeholder="Football"
              required
            />

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Sport type</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PRESET_SLUGS.map((slug) => {
                  const preset = PRESETS[slug]
                  const active = form.preset === slug
                  return (
                    <button
                      key={slug}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPreset(slug)}
                      className={[
                        'flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-left text-sm font-semibold transition-colors',
                        active
                          ? 'border-brand bg-surface-low text-brand'
                          : 'border-hairline bg-surface text-ink-muted hover:text-ink-900',
                      ].join(' ')}
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        {preset.icon}
                      </span>
                      {preset.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs text-ink-muted">
                Sets the match segments, table points, stat fields and prediction card for this sport.
                {form.preset === 'athletics'
                  ? ' A placing sport has no fixtures.'
                  : ` A match is recorded in ${presetFor(form.preset).segments.label.toLowerCase()}s.`}
              </p>
            </div>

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

            <div className="flex flex-col gap-1.5">
              <Segmented
                label="Predictions"
                value={form.prediction_kind}
                onChange={(value) => {
                  setPredictionTouched(true)
                  setField('prediction_kind', value)
                }}
                options={PREDICTION_OPTIONS}
              />
              <p className="text-xs text-ink-muted">{PREDICTION_HELP[form.prediction_kind]}</p>
            </div>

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
              label={`${representativeLabel(form.preset)}s a level`}
              type="number"
              value={form.representatives}
              onChange={(event) => setField('representatives', event.target.value)}
              helper="How many people one level fields. It is a count, not a roster — the names live on the Squads tab, and a seat with no name yet shows as Rep 1."
            />

            <label className="flex items-start gap-3 rounded-md border border-hairline p-3">
              <input
                type="checkbox"
                checked={Boolean(form.board_games)}
                onChange={(event) => setField('board_games', event.target.checked)}
                className="mt-1"
              />
              <span className="text-sm text-ink">
                <span className="font-semibold text-ink-900">Four-level boards</span>
                <span className="mt-1 block text-ink-muted">
                  One table seats all four levels and the finishing order is recorded on the Squads tab. The sport
                  has no fixtures; its placings come from the board table.
                </span>
              </span>
            </label>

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
