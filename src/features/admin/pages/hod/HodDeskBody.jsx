import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../../../../components/ui/Button'
import { HOD_QUERY_KEY, fillBracket, saveMatchFields, saveMatchResult } from '../../../../data/hod'
import { MatchClockPanel, MatchEventPanel, MatchPhotoPanel, MatchPlayerStatsPanel } from './HodMatchPanels'
import MatchSegmentSheet from './MatchSegmentSheet'
import {
  HOD_FAN_QUERY_KEY,
  saveBallot,
  saveNominee,
  useMatchBallotQuery,
} from '../../../../data/hodFan'
import { teamLabel } from '../../../../../api/_lib/hodStandings.js'
import { compareMatches } from '../../../../../api/_lib/hodFormat.js'
import { presetFor, scoreLabel } from '../../../../../api/_lib/hodPresets.js'
import { stageLabel } from '../../../../lib/hodView'
import {
  dayKeyOfMatch,
  formatDayKey,
  formatKickoff,
  lagosDayKey,
  shiftDayKey,
} from '../../../../lib/hodTime'
import { Notice, Panel, SportPicker } from './HodAdminPanels'

function Stepper({ label, value, onChange, step = 1 }) {
  const number = value === '' ? 0 : Number(value)
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="sr-only">{label}</span>
      <button
        type="button"
        aria-label={`${label} plus ${step}`}
        onClick={() => onChange(String(Math.round((number + step) * 10) / 10))}
        className="flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low"
      >
        <span className="material-symbols-outlined" aria-hidden="true">
          add
        </span>
      </button>
      <input
        type="number"
        min="0"
        step={step}
        inputMode="decimal"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-14 w-16 rounded-md border border-hairline bg-surface text-center font-display text-3xl font-bold text-ink-900"
      />
      <button
        type="button"
        aria-label={`${label} minus ${step}`}
        disabled={number <= 0}
        onClick={() => onChange(String(Math.max(0, Math.round((number - step) * 10) / 10)))}
        className="flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low disabled:opacity-40"
      >
        <span className="material-symbols-outlined" aria-hidden="true">
          horizontal_rule
        </span>
      </button>
    </div>
  )
}

function DeskMatchCard({ match, home, away, teams, sport, sportMatches, stageCount }) {
  const queryClient = useQueryClient()
  const [scores, setScores] = useState({
    home: match.home_score ?? '',
    away: match.away_score ?? '',
    homePens: match.home_pens ?? '',
    awayPens: match.away_pens ?? '',
  })
  const [seenUpdatedAt, setSeenUpdatedAt] = useState(match.updated_at)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [saving, setSaving] = useState(false)

  // Reset the sheet only when the saved result actually changed. The card is keyed on the match id, not on
  // `updated_at`, because the clock writes `updated_at` every time it is started or paused and a remount would
  // take a half-typed score with it. A refetch of an unrelated match leaves this component mounted and untouched.
  const savedLine = `${match.home_score ?? ''}:${match.away_score ?? ''}:${match.home_pens ?? ''}:${match.away_pens ?? ''}:${match.status}`
  const lastSavedLine = useRef(savedLine)
  useEffect(() => {
    if (lastSavedLine.current === savedLine) return
    lastSavedLine.current = savedLine
    setScores({
      home: match.home_score ?? '',
      away: match.away_score ?? '',
      homePens: match.home_pens ?? '',
      awayPens: match.away_pens ?? '',
    })
  }, [savedLine, match.home_score, match.away_score, match.home_pens, match.away_pens, match.status])

  const preset = presetFor(sport?.preset)
  const level = scores.home !== '' && scores.away !== '' && Number(scores.home) === Number(scores.away)
  // Only a sport that can draw and is decided by a shootout asks for penalties. A level volleyball match is
  // not waiting for a shootout, it is a score that has not been finished yet.
  const needsPens = level && match.stage !== 'group' && preset.draw && ['football', 'fifa', 'efootball'].includes(preset.slug)
  const step = preset.slug === 'chess' ? 0.5 : 1

  async function save(status) {
    setError('')
    setMessage('')
    setConflict(false)

    const homeScore = scores.home === '' ? null : Number(scores.home)
    const awayScore = scores.away === '' ? null : Number(scores.away)
    if (status === 'final' && (homeScore === null || awayScore === null)) {
      setError('Enter both scores before marking the match final.')
      return
    }
    if (status === 'final' && level && !preset.draw) {
      setError(
        `${preset.label} cannot end level — record the overtime or the winning ${preset.segments.label.toLowerCase()}.`,
      )
      return
    }
    if (status === 'final' && needsPens) {
      const homePens = scores.homePens === '' ? null : Number(scores.homePens)
      const awayPens = scores.awayPens === '' ? null : Number(scores.awayPens)
      if (homePens === null || awayPens === null) {
        setError('A level knockout needs a shootout score to decide it.')
        return
      }
      if (homePens === awayPens) {
        setError('A shootout cannot end level.')
        return
      }
    }

    const patch = {
      home_score: homeScore,
      away_score: awayScore,
      home_pens: needsPens && scores.homePens !== '' ? Number(scores.homePens) : null,
      away_pens: needsPens && scores.awayPens !== '' ? Number(scores.awayPens) : null,
      status,
    }

    setSaving(true)
    try {
      const rows = await saveMatchResult({ id: match.id, seenUpdatedAt, patch })
      if (rows.length === 0) {
        setConflict(true)
        setError('Someone else saved this match — refreshed.')
        queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
        return
      }
      setSeenUpdatedAt(rows[0].updated_at)
      setMessage(status === 'final' ? 'Final score saved.' : 'Marked live.')
      // A sport that was deleted mid-save has no format to advance. The score still saved.
      if (sport) {
        try {
          await fillBracket({
            teams,
            format: sport.format,
            preset: sport.preset,
            matches: sportMatches.map((row) => (row.id === match.id ? rows[0] : row)),
          })
        } catch {
          // The score is saved; the bracket can be repaired from the Fixtures tab.
          setMessage('Score saved, but the bracket could not be advanced. Run Fill bracket on Fixtures.')
        }
      }
      queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  // The clock is written through the same compare-and-swap as a score, so a period change cannot revert a
  // result another admin saved a second earlier. Its own save is deliberately quiet: no bracket fill, because a
  // clock is not a result.
  async function saveClock(patch, successMessage = 'Clock saved.') {
    if (!patch) return
    setError('')
    setMessage('')
    setConflict(false)
    setSaving(true)
    try {
      const rows = await saveMatchFields({ id: match.id, seenUpdatedAt, patch })
      if (rows.length === 0) {
        setConflict(true)
        setError('Someone else saved this match — refreshed.')
        queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
        return
      }
      setSeenUpdatedAt(rows[0].updated_at)
      setMessage(successMessage)
      queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <article
      className={[
        'rounded-lg border bg-surface p-4 shadow-md',
        match.status === 'live' ? 'border-orange-500' : 'border-hairline',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-[.05em] text-orange-600">
          {sport ? `${sport.name} · ` : ''}
          {stageLabel(match.stage, match.slot, stageCount)}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[.04em] text-ink-muted">{match.status}</span>
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <div className="min-w-0 pt-2 text-right">
          <div className="text-base font-bold text-ink-900">{home ? teamLabel(home) : 'TBD'}</div>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold uppercase tracking-[.05em] text-ink-muted">
            {scoreLabel(preset.slug)}
          </span>
          <div className="flex items-start gap-2">
            <Stepper
              label={`${home ? teamLabel(home) : 'Home'} ${scoreLabel(preset.slug).toLowerCase()}`}
              step={step}
              value={scores.home}
              onChange={(value) => setScores((previous) => ({ ...previous, home: value }))}
            />
            <span className="pt-4 text-lg font-bold text-ink-muted">:</span>
            <Stepper
              label={`${away ? teamLabel(away) : 'Away'} ${scoreLabel(preset.slug).toLowerCase()}`}
              step={step}
              value={scores.away}
              onChange={(value) => setScores((previous) => ({ ...previous, away: value }))}
            />
          </div>
        </div>
        <div className="min-w-0 pt-2">
          <div className="text-base font-bold text-ink-900">{away ? teamLabel(away) : 'TBD'}</div>
        </div>
      </div>

      {needsPens && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-hairline bg-surface-low px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">Penalties</span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              value={scores.homePens}
              aria-label="Home penalties"
              onChange={(event) => setScores((previous) => ({ ...previous, homePens: event.target.value }))}
              className="h-11 w-14 rounded-md border border-hairline bg-surface text-center text-lg font-bold text-ink-900"
            />
            <span className="text-ink-muted">–</span>
            <input
              type="number"
              min="0"
              value={scores.awayPens}
              aria-label="Away penalties"
              onChange={(event) => setScores((previous) => ({ ...previous, awayPens: event.target.value }))}
              className="h-11 w-14 rounded-md border border-hairline bg-surface text-center text-lg font-bold text-ink-900"
            />
          </div>
        </div>
      )}

      <MatchClockPanel match={match} sport={sport} saving={saving} onPatch={saveClock} />

      <MatchSegmentSheet
        match={match}
        sport={sport}
        teams={teams}
        onTotals={(totals) => setScores((previous) => ({ ...previous, ...totals }))}
      />

      <MatchPlayerStatsPanel match={match} sport={sport} teams={teams} />
      <MatchPhotoPanel match={match} />

      {/* Per match, not per sport: an early round may ask only for the score, and the same football sport
          can ask for a scorer in the final. */}
      <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-ink-muted">
        <input
          type="checkbox"
          checked={Boolean(match.prediction_extras)}
          disabled={saving}
          onChange={(event) =>
            saveClock(
              { prediction_extras: event.target.checked },
              event.target.checked
                ? 'Fans will also be asked for the first scorer and a red card.'
                : 'Fans will only be asked for the result.',
            )
          }
          className="h-4 w-4 accent-orange-500"
        />
        Ask fans for the first scorer and a red card
      </label>

      <div className="mt-3 text-xs text-ink-muted">
        {formatKickoff(match.starts_at)}
        {match.venue ? ` · ${match.venue}` : ''}
      </div>

      {conflict && <Notice tone="danger">Someone else saved this match — reloaded to the latest sheet.</Notice>}
      {error && !conflict && <p className="mt-2 text-sm text-danger">{error}</p>}
      {message && <p className="mt-2 text-sm text-success">{message}</p>}

      <div className="mt-3 flex gap-2">
        <Button
          size="md"
          variant="secondary"
          className="flex-1"
          disabled={saving || match.status === 'final'}
          onClick={() => save('live')}
        >
          Mark live
        </Button>
        <Button size="md" className="flex-1" loading={saving} onClick={() => save('final')}>
          Save final
        </Button>
      </div>

      {match.status === 'final' && <PotmNominator match={match} teams={teams} />}
      <MatchEventPanel match={match} sport={sport} teams={teams} />
    </article>
  )
}

/**
 * The scorer already knows who played, so the shortlist starts here rather than on the Fans tab.
 * Four names is the ballot's practical size: a group of friends can agree on one of four.
 */
function PotmNominator({ match, teams }) {
  const queryClient = useQueryClient()
  const query = useMatchBallotQuery(match.id)
  const [selected, setSelected] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)

  const ballot = query.data?.ballot
  const nominees = query.data?.nominees ?? []
  const players = teams.flatMap((team) => (team.players ?? []).map((player) => ({ ...player, team })))
  const voteLink = `${window.location.origin}/hod-games/vote/${match.id}`

  function toggle(id) {
    setSelected((previous) => {
      if (previous.includes(id)) return previous.filter((value) => value !== id)
      if (previous.length >= 4) return previous
      return [...previous, id]
    })
  }

  async function openBallot() {
    if (selected.length === 0) {
      setError('Choose at least one player for the shortlist.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await saveBallot({ matchId: match.id, closesAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() })
      for (const [index, id] of selected.entries()) {
        const player = players.find((row) => row.id === id)
        await saveNominee({
          matchId: match.id,
          displayName: player?.full_name ?? 'Player',
          playerId: id,
          sort: index,
        })
      }
      await queryClient.invalidateQueries({ queryKey: HOD_FAN_QUERY_KEY })
      setSelected([])
    } catch (openError) {
      setError(openError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="mt-3 border-t border-hairline pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand">
        {ballot ? 'Player of the Match ballot' : 'Nominate for Player of the Match'}
      </summary>

      {ballot ? (
        <div className="mt-2 text-sm">
          <p className="text-ink-muted">Shortlist: {nominees.map((row) => row.display_name).join(', ') || 'none yet'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <a href={voteLink} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand hover:underline">
              Open vote page
            </a>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(voteLink)
                setCopied(true)
              }}
              className="font-semibold text-brand hover:underline"
            >
              {copied ? 'Link copied' : 'Copy vote link'}
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Closing time, reveal and write-ins are on the Fans tab.</p>
        </div>
      ) : (
        <div className="mt-2">
          <div className="grid gap-1 sm:grid-cols-2">
            {players.map((player) => (
              <label key={player.id} className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={selected.includes(player.id)}
                  disabled={!selected.includes(player.id) && selected.length >= 4}
                  onChange={() => toggle(player.id)}
                  className="h-4 w-4 accent-orange-500"
                />
                {player.full_name}
                <span className="text-xs text-ink-muted">{teamLabel(player.team)}</span>
              </label>
            ))}
          </div>
          {players.length === 0 && <p className="text-sm text-ink-muted">Add the squads first.</p>}
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" loading={saving} onClick={openBallot}>
              Open ballot
            </Button>
            <span className="text-xs text-ink-muted">Choose up to four players. Voting stays open for 24 hours.</span>
          </div>
        </div>
      )}
    </details>
  )
}

export default function HodDeskBody({ bundle }) {
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const [sportId, setSportId] = useState('all')
  const [day, setDay] = useState(() => lagosDayKey(new Date()))

  useEffect(() => {
    if (sportId !== 'all' && !sports.some((sport) => sport.id === sportId)) setSportId('all')
  }, [sports, sportId])

  if (!bundle?.edition) return <Notice>Create the edition on the Edition tab first.</Notice>

  const teams = bundle.teams ?? []
  const teamsById = new Map(teams.map((team) => [team.id, team]))
  const inSport = (match) => sportId === 'all' || match.sport_id === sportId

  const dayMatches = (bundle.matches ?? [])
    .filter((match) => inSport(match) && dayKeyOfMatch(match) === day)
    .sort(compareMatches)
  const undated = (bundle.matches ?? []).filter(
    (match) => inSport(match) && !match.starts_at && match.status !== 'final',
  )

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title="Games desk"
        description="Score from a phone at the venue. A save checks that nobody else saved this match first."
      >
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Day</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setDay((current) => shiftDayKey(current, -1))}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <input
                type="date"
                value={day}
                onChange={(event) => setDay(event.target.value)}
                aria-label="Match day"
                className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              />
              <button
                type="button"
                aria-label="Next day"
                onClick={() => setDay((current) => shiftDayKey(current, 1))}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface text-ink hover:bg-surface-low"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </div>

          <SportPicker
            sports={[{ id: 'all', name: 'All sports' }, ...sports]}
            value={sportId}
            onChange={setSportId}
            label="Filter"
          />
        </div>

        <p className="mt-4 text-sm font-semibold text-ink-900">
          {formatDayKey(day)} · {dayMatches.length} {dayMatches.length === 1 ? 'match' : 'matches'}
        </p>
      </Panel>

      {dayMatches.length === 0 ? (
        <Notice>No fixtures on this day. Move to another day or generate fixtures first.</Notice>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {dayMatches.map((match) => {
            const sport = sports.find((row) => row.id === match.sport_id)
            const stageCount = (bundle.matches ?? []).filter(
              (row) => row.sport_id === match.sport_id && row.stage === match.stage,
            ).length
            return (
              <DeskMatchCard
                key={match.id}
                match={match}
                home={teamsById.get(match.home_team_id)}
                away={teamsById.get(match.away_team_id)}
                teams={teams.filter((team) => team.sport_id === match.sport_id)}
                sport={sport}
                sportMatches={(bundle.matches ?? []).filter((row) => row.sport_id === match.sport_id)}
                stageCount={stageCount}
              />
            )
          })}
        </div>
      )}

      {undated.length > 0 && (
        <Panel title="No start time" description="Give these a time on the Fixtures tab, or score them here.">
          <div className="grid gap-4 lg:grid-cols-2">
            {undated.map((match) => {
              const sport = sports.find((row) => row.id === match.sport_id)
              return (
                <DeskMatchCard
                  key={match.id}
                  match={match}
                  home={teamsById.get(match.home_team_id)}
                  away={teamsById.get(match.away_team_id)}
                  teams={teams.filter((team) => team.sport_id === match.sport_id)}
                  sport={sport}
                  sportMatches={(bundle.matches ?? []).filter((row) => row.sport_id === match.sport_id)}
                  stageCount={1}
                />
              )
            })}
          </div>
        </Panel>
      )}
    </div>
  )
}
