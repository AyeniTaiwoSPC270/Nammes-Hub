import { useState } from 'react'
import Button from '../../../../components/ui/Button'
import {
  useDeleteMatchEventMutation,
  useDeletePlayerStatsMutation,
  useMatchEventsQuery,
  useMatchPlayerStatsQuery,
  useSaveMatchEventMutation,
  useSavePlayerStatsMutation,
} from '../../../../data/hod'
import {
  cleanPlayerStats,
  playerStatFields,
  playerStatLine,
} from '../../../../../api/_lib/hodPlayerStats.js'
import {
  useDeleteMatchPhotoMutation,
  useMatchPhotosQuery,
  useUploadMatchPhotoMutation,
} from '../../../../data/hodPhotos'
import { clockState, nextPeriodPatch, pausePatch, resetClockPatch, startPatch } from '../../../../../api/_lib/hodClock.js'
import { HOD_EVENT_KINDS } from '../../../../lib/hodEvents'
import { teamLabel } from '../../../../../api/_lib/hodStandings.js'
import { cleanPreset } from '../../../../../api/_lib/hodPresets.js'
import { useNow } from '../../../../lib/useNow'

/**
 * The venue clock, driven from the desk. Every button writes one patch through the same compare-and-swap the
 * score uses, so two phones on the touchline cannot set two different periods: the second save gets a conflict
 * and reloads instead of winning.
 */
export function MatchClockPanel({ match, sport, saving, onPatch }) {
  const config = clockState({ match, sport })
  const now = useNow(match.status === 'live' && config.enabled ? 1000 : 0)
  if (!config.enabled) {
    return (
      <p className="mt-3 rounded-md border border-hairline bg-surface-low px-3 py-2 text-xs text-ink-muted">
        No clock for this sport. Set the periods and length on the Sports tab — 2 × 45 for football, 4 × 10 for
        basketball, 0 for a sport that is not timed.
      </p>
    )
  }

  const state = clockState({ match, sport, now })
  const start = startPatch(match, now)
  const pause = pausePatch(match, now)
  const next = nextPeriodPatch(match, sport, now)
  const added = Number(match.clock_added_minutes) || 0

  return (
    <div className="mt-3 rounded-md border border-hairline bg-surface-low px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-lg font-bold tabular-nums text-ink-900">
          {state.phase === 'ready' ? '0:00' : state.label ?? '—'}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[.04em] text-ink-muted">
          {state.periodLabel} · {state.phase}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-ink-muted">
        {state.minutes} minutes a period, {state.periods} {state.periods === 1 ? 'period' : 'periods'}. Added time is
        shown as +minutes.
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={!start || saving}
          onClick={() => start && onPatch(start)}
        >
          {state.phase === 'paused' ? 'Resume' : 'Start'}
        </Button>
        <Button size="sm" variant="secondary" disabled={!pause || saving} onClick={() => pause && onPatch(pause)}>
          Pause
        </Button>
        <Button size="sm" variant="secondary" disabled={!next || saving} onClick={() => next && onPatch(next)}>
          Next period
        </Button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Added time</span>
        <button
          type="button"
          aria-label="One minute less added time"
          disabled={saving || added <= 0}
          onClick={() => onPatch({ clock_added_minutes: Math.max(0, added - 1) })}
          className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            horizontal_rule
          </span>
        </button>
        <span className="w-8 text-center font-mono text-sm font-bold text-ink-900">{added}</span>
        <button
          type="button"
          aria-label="One minute more added time"
          disabled={saving || added >= 30}
          onClick={() => onPatch({ clock_added_minutes: Math.min(30, added + 1) })}
          className="flex h-9 w-9 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            add
          </span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onPatch(resetClockPatch())}
          className="ml-auto inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-brand hover:text-brand-orange disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            restart_alt
          </span>
          Reset to 0:00
        </button>
      </div>
    </div>
  )
}

/**
 * The event log: goals, cards and points, one tap each. It writes straight from the desk because the person who
 * saw the goal is standing there; the public timeline reads the same rows the moment they land.
 */
export function MatchEventPanel({ match, sport, teams }) {
  const query = useMatchEventsQuery(match.id)
  const addMutation = useSaveMatchEventMutation()
  const removeMutation = useDeleteMatchEventMutation()
  const [side, setSide] = useState('home')
  const [kind, setKind] = useState('goal')
  const [playerId, setPlayerId] = useState('')
  const [minute, setMinute] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const home = teams.find((team) => team.id === match.home_team_id) ?? null
  const away = teams.find((team) => team.id === match.away_team_id) ?? null
  const team = side === 'home' ? home : away
  const players = team?.players ?? []
  const clock = clockState({ match, sport })
  const teamsById = new Map(teams.map((row) => [row.id, row]))
  const playersById = new Map(teams.flatMap((row) => (row.players ?? []).map((player) => [player.id, player])))

  async function addEvent() {
    if (!team) return
    setError('')
    setSaving(true)
    try {
      await addMutation.mutateAsync({
        matchId: match.id,
        teamId: team.id,
        playerId: playerId || null,
        kind,
        minute: minute === '' ? clock.minute ?? null : minute,
        note,
      })
      setPlayerId('')
      setNote('')
      setMinute('')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function removeEvent(id) {
    setError('')
    try {
      await removeMutation.mutateAsync(id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const events = query.data ?? []

  return (
    <details className="mt-3 border-t border-hairline pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">
        Match events {events.length > 0 ? `(${events.length})` : ''}
      </summary>

      <div className="mt-3 flex flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          {['home', 'away'].map((value) => {
            const label = value === 'home' ? home : away
            return (
              <button
                key={value}
                type="button"
                aria-pressed={side === value}
                onClick={() => {
                  setSide(value)
                  setPlayerId('')
                }}
                className={[
                  'min-h-9 rounded-md border px-3 py-1 text-xs font-semibold',
                  side === value ? 'border-brand bg-surface-low text-brand' : 'border-hairline bg-surface text-ink-muted',
                ].join(' ')}
              >
                {label ? teamLabel(label) : 'TBD'}
              </button>
            )
          })}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">Event</span>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value)}
              className="min-h-10 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink"
            >
              {HOD_EVENT_KINDS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">Player</span>
            <select
              value={playerId}
              onChange={(event) => setPlayerId(event.target.value)}
              className="min-h-10 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink"
            >
              <option value="">No named player</option>
              {players.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.jersey_no ? `#${player.jersey_no} ` : ''}
                  {player.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">Minute</span>
            <input
              type="number"
              min="0"
              max="200"
              value={minute}
              placeholder="From the clock"
              onChange={(event) => setMinute(event.target.value)}
              className="min-h-10 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">Note</span>
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Header from a corner"
              className="min-h-10 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink"
            />
          </label>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex items-center gap-3">
          <Button size="sm" variant="secondary" loading={saving} onClick={addEvent} disabled={!team}>
            Add event
          </Button>
          <span className="text-xs text-ink-muted">The minute fills in from the clock when you leave it blank.</span>
        </div>

        {events.length > 0 && (
          <ul className="mt-1 divide-y divide-hairline">
            {events.map((event) => (
              <li key={event.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-mono text-xs text-ink-muted">{event.minute == null ? '–' : `${event.minute}'`}</span>{' '}
                  <span className="font-semibold text-ink-900">
                    {HOD_EVENT_KINDS.find((option) => option.value === event.kind)?.label ?? event.kind}
                  </span>
                  {event.player_id && playersById.get(event.player_id) && (
                    <span className="text-ink-muted"> · {playersById.get(event.player_id).full_name}</span>
                  )}
                  {event.team_id && teamsById.get(event.team_id) && (
                    <span className="text-ink-muted"> · {teamLabel(teamsById.get(event.team_id))}</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => removeEvent(event.id)}
                  className="shrink-0 text-xs font-semibold text-danger hover:underline"
                >
                                    Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}

/**
 * The fixture's gallery. Uploads go to the events bucket under `hod/<matchId>/`, so the bucket and its
 * policies are one place for both modules; the public match page renders the same rows.
 *
 * A batch of files is uploaded one at a time and the progress is a count, so a slow venue connection does
 * not look frozen.
 */
export function MatchPhotoPanel({ match }) {
  const query = useMatchPhotosQuery(match.id)
  const uploadMutation = useUploadMatchPhotoMutation()
  const deleteMutation = useDeleteMatchPhotoMutation()
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')

  const photos = query.data ?? []

  async function handleFiles(event) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    setError('')
    try {
      for (let index = 0; index < files.length; index += 1) {
        setProgress({ done: index, total: files.length })
        await uploadMutation.mutateAsync({ matchId: match.id, file: files[index] })
      }
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setProgress(null)
    }
  }

  return (
    <details className="mt-3 border-t border-hairline pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">
        Photos {photos.length > 0 ? `(${photos.length})` : ''}
      </summary>

      <div className="mt-3 flex flex-col gap-3">
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-hairline bg-surface-low px-3 py-2.5 text-xs font-semibold text-ink-muted hover:bg-hairline/20">
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            add_photo_alternate
          </span>
          {progress ? `Uploading ${progress.done + 1} of ${progress.total}…` : 'Upload photos'}
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleFiles}
            disabled={Boolean(progress)}
            className="hidden"
          />
        </label>

        {match.photo_url && (
          <p className="text-xs text-ink-muted">
            The old album link is still shown on the page until this gallery has a photo.
          </p>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((photo) => (
              <div key={photo.id} className="relative aspect-[4/3] overflow-hidden rounded-md bg-surface-low">
                <img src={photo.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(photo)}
                  aria-label="Delete photo"
                  className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-danger text-white"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  )
}

/**
 * Per-player counts for one match. Separate from the score sheet on purpose: a goal is a stat and the score
 * is the record, and the score already goes through a compare-and-swap. A stat line is a tally a person
 * corrects at their leisure, so it saves on its own and cannot move a result.
 */
export function MatchPlayerStatsPanel({ match, sport, teams }) {
  const preset = cleanPreset(sport?.preset)
  const fields = playerStatFields(preset)
  const query = useMatchPlayerStatsQuery(match.id)
  const saveMutation = useSavePlayerStatsMutation()
  const removeMutation = useDeletePlayerStatsMutation()
  const [playerId, setPlayerId] = useState('')
  const [values, setValues] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const sides = [match.home_team_id, match.away_team_id].filter(Boolean)
  const squad = teams.filter((team) => sides.includes(team.id))
  const playersById = new Map(squad.flatMap((team) => (team.players ?? []).map((player) => [player.id, player])))
  const rows = query.data ?? []
  const rowFor = (id) => rows.find((row) => row.player_id === id) ?? null

  if (fields.length === 0) {
    return (
      <p className="mt-3 rounded-md border border-hairline bg-surface-low px-3 py-2 text-xs text-ink-muted">
        {sport?.name ?? 'This sport'} records no per-player counts — its result is the board or the
        finishing order, which the segment sheet already holds.
      </p>
    )
  }

  function pick(id) {
    setPlayerId(id)
    setError('')
    const existing = rowFor(id)
    const next = {}
    for (const field of fields) next[field.key] = existing?.stats?.[field.key] ?? ''
    setValues(next)
  }

  async function save() {
    if (!playerId) {
      setError('Pick a player first.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const stats = cleanPlayerStats(values, preset)
      const existing = rowFor(playerId)
      if (Object.keys(stats).length === 0) {
        if (existing) await removeMutation.mutateAsync(existing.id)
      } else {
        await saveMutation.mutateAsync({ id: existing?.id ?? null, matchId: match.id, playerId, stats })
      }
      setPlayerId('')
      setValues({})
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="mt-3 border-t border-hairline pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">
        Player stats {rows.length > 0 ? `(${rows.length})` : ''}
      </summary>

      <div className="mt-3 flex flex-col gap-2">
        <select
          value={playerId}
          onChange={(event) => pick(event.target.value)}
          className="min-h-10 rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-sm text-ink"
          aria-label="Player"
        >
          <option value="">Add a player’s line…</option>
          {squad.map((team) => (
            <optgroup key={team.id} label={teamLabel(team)}>
              {(team.players ?? []).map((player) => (
                <option key={player.id} value={player.id}>
                  {player.full_name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {playerId && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {fields.map((field) => (
                <label key={field.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-ink-muted">{field.label}</span>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    inputMode="numeric"
                    value={values[field.key] ?? ''}
                    onChange={(event) =>
                      setValues((previous) => ({ ...previous, [field.key]: event.target.value }))
                    }
                    className="h-10 w-20 rounded-md border border-hairline bg-surface text-center text-sm font-bold text-ink-900"
                  />
                </label>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <Button size="sm" variant="secondary" loading={saving} onClick={save}>
                Save line
              </Button>
              <span className="text-xs text-ink-muted">Emptying every box removes the line.</span>
            </div>
          </>
        )}

        {error && <p className="text-sm text-danger">{error}</p>}

        {rows.length > 0 && (
          <ul className="mt-1 divide-y divide-hairline">
            {rows.map((row) => {
              const player = playersById.get(row.player_id)
              const line = playerStatLine(row.stats, preset)
              if (!player || line.length === 0) return null
              return (
                <li key={row.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold text-ink-900">{player.full_name}</span>
                    <span className="text-ink-muted">
                      {' '}
                      · {line.map((entry) => `${entry.label} ${entry.value}`).join(' · ')}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(row.id)}
                    className="shrink-0 text-xs font-semibold text-danger hover:underline"
                  >
                    Remove
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </details>
  )
}
