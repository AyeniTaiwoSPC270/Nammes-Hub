import { useState } from 'react'
import Button from '../../../components/ui/Button'
import {
  useDeleteMatchEventMutation,
  useMatchEventsQuery,
  useSaveMatchEventMutation,
} from '../../../data/hod'
import { clockState, nextPeriodPatch, pausePatch, resetClockPatch, startPatch } from '../../../../api/_lib/hodClock.js'
import { HOD_EVENT_KINDS } from '../../../lib/hodEvents'
import { teamLabel } from '../../../../api/_lib/hodStandings.js'
import { useNow } from '../../../lib/useNow'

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
