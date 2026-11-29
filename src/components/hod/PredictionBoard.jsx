import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../ui/Button'
import TurnstileWidget, { useTurnstile } from '../TurnstileWidget'
import { HOD_FAN_QUERY_KEY, submitPredictions } from '../../data/hodFan'
import { PREDICTION_LEVELS, cleanPredictionKind, predictionPoints, resultPick } from '../../../api/_lib/hodFan.js'
import { formatScore } from '../../../api/_lib/hodPresets.js'
import { stageLabel } from '../../lib/hodView'
import { formatDayKey, formatKickoff, lagosDayKey } from '../../lib/hodTime'

const NO_TIME = 'no-time'

/**
 * Why a row cannot be edited, or null when it can. A fixture without a kick-off has no defensible
 * lock, so it stays open until the desk marks it live — the Fans tab warns the admin about those.
 */
function lockReason(match, now) {
  if (match.status === 'final') return 'final'
  if (match.status === 'live') return 'started'
  if (match.starts_at && new Date(match.starts_at).getTime() <= now) return 'started'
  return null
}

function teamName(team) {
  return team ? team.name || `${team.level} Level` : 'TBD'
}

/** "100 Level win" / "Draw", so an outcome reads as a sentence rather than a stored code. */
function outcomeText(pick, home, away) {
  if (pick === 'home') return `${home} win`
  if (pick === 'away') return `${away} win`
  if (pick === 'draw') return 'Draw'
  return ''
}

function PickButton({ active, disabled, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={[
        'min-h-11 min-w-0 truncate rounded-md border px-2 text-xs font-semibold transition-colors disabled:opacity-60',
        active
          ? 'border-brand bg-brand text-white'
          : 'border-hairline bg-surface text-ink hover:bg-surface-low',
      ].join(' ')}
    >
      {children}
    </button>
  )
}

function DayHeading({ day }) {
  return (
    <h3 className="mb-2 text-xs font-bold uppercase tracking-[.06em] text-orange-600">
      {day === NO_TIME ? 'No start time yet' : formatDayKey(day)}
    </h3>
  )
}

function PointsChip({ points }) {
  if (points == null) return null
  const tone =
    points >= 5 ? 'bg-success-bg text-success' : points > 0 ? 'bg-orange-100 text-orange-600' : 'bg-surface-low text-ink-muted'
  return (
    <span className={['rounded-full px-2 py-0.5 font-mono text-xs font-bold tabular-nums', tone].join(' ')}>
      +{points}
    </span>
  )
}

export default function PredictionBoard({ data }) {
  const queryClient = useQueryClient()
  const captcha = useTurnstile()
  const now = Date.now()

  const [nickname, setNickname] = useState(data.nickname ?? '')
  const [level, setLevel] = useState(data.level ?? PREDICTION_LEVELS[0])
  // One row per fixture, holding whichever shape that sport asked for: two scores, or a home/draw/away pick.
  const [entries, setEntries] = useState(() => {
    const initial = {}
    for (const pick of data.mine ?? []) {
      initial[pick.match_id] = {
        home: pick.home_score != null ? String(pick.home_score) : '',
        away: pick.away_score != null ? String(pick.away_score) : '',
        pick: pick.pick ?? '',
        scorerId: pick.first_scorer_id ?? '',
        redCard: pick.red_card_pick === true ? 'yes' : pick.red_card_pick === false ? 'no' : '',
      }
    }
    return initial
  })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [sportId, setSportId] = useState('')
  const hashHandled = useRef(false)

  const entered = Boolean(data.nickname)

  const teamsById = useMemo(() => new Map((data.teams ?? []).map((team) => [team.id, team])), [data.teams])
  const sportsById = useMemo(() => new Map((data.sports ?? []).map((sport) => [sport.id, sport])), [data.sports])
  const mineByMatch = useMemo(
    () => new Map((data.mine ?? []).map((pick) => [pick.match_id, pick])),
    [data.mine],
  )

  // Only fixtures with two named levels are predictable; a bracket slot showing TBD has no opponent.
  const matches = useMemo(
    () =>
      (data.matches ?? [])
        .filter((match) => match.home_team_id && match.away_team_id)
        .sort((a, b) => {
          if (a.starts_at && b.starts_at) return new Date(a.starts_at) - new Date(b.starts_at)
          if (a.starts_at) return -1
          if (b.starts_at) return 1
          return (a.slot ?? 0) - (b.slot ?? 0)
        }),
    [data.matches],
  )

  // One tab per sport, in the edition's own order, carrying how many of its fixtures are still open.
  const sportTabs = useMemo(() => {
    const tabs = []
    for (const match of matches) {
      let tab = tabs.find((entry) => entry.id === match.sport_id)
      if (!tab) {
        tab = {
          id: match.sport_id,
          name: sportsById.get(match.sport_id)?.name ?? 'Sport',
          icon: sportsById.get(match.sport_id)?.icon || 'trophy',
          total: 0,
          open: 0,
        }
        tabs.push(tab)
      }
      tab.total += 1
      if (!lockReason(match, now)) tab.open += 1
    }
    return tabs
  }, [matches, sportsById, now])

  const active = sportTabs.find((tab) => tab.id === sportId) ?? sportTabs[0] ?? null

  // A `#matchId` link — from a fixture row's Predict button or a shared message — opens the right sport
  // rather than dropping the visitor at the top of another one's list.
  useEffect(() => {
    if (hashHandled.current) return
    const id = window.location.hash.replace('#', '')
    if (!id) return
    const target = (data.matches ?? []).find((match) => match.id === id)
    if (!target) return
    // Only once: the card polls while a match is live, and re-scrolling to the linked fixture on every
    // refetch would fight the visitor for control of the page.
    hashHandled.current = true
    setSportId(target.sport_id)
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [data.matches])

  const days = useMemo(() => {
    const groups = []
    for (const match of matches) {
      if (active && match.sport_id !== active.id) continue
      const key = lagosDayKey(match.starts_at) ?? NO_TIME
      let group = groups.find((entry) => entry.key === key)
      if (!group) {
        group = { key, matches: [] }
        groups.push(group)
      }
      group.matches.push(match)
    }
    return groups
  }, [matches, active])

  function setScore(matchId, side, value) {
    const digits = value.replace(/[^\d]/g, '').slice(0, 2)
    setEntries((previous) => ({
      ...previous,
      [matchId]: { ...previous[matchId], home: '', away: '', [side]: digits },
    }))
  }

  function setPick(matchId, pick) {
    setEntries((previous) => ({ ...previous, [matchId]: { ...previous[matchId], pick } }))
  }

  function setExtra(matchId, key, value) {
    setEntries((previous) => ({ ...previous, [matchId]: { ...previous[matchId], [key]: value } }))
  }

  // Only a match the organiser marked for extras sends them; a blank answer is `null`, not an empty string,
  // because the column is a uuid or a boolean and "not answered" has to stay distinguishable.
  function extraPicks(match, row) {
    if (!match.prediction_extras) return {}
    return {
      firstScorerId: row?.scorerId || null,
      redCardPick: row?.redCard || null,
    }
  }

  const kindOf = (match) => cleanPredictionKind(sportsById.get(match.sport_id)?.prediction_kind)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (!entered && nickname.trim().length < 2) {
      setError('Choose a nickname of at least 2 characters.')
      return
    }

    const picks = []
    for (const match of matches) {
      if (lockReason(match, now)) continue
      const row = entries[match.id]
      if (!row) continue

      if (kindOf(match) !== 'score') {
        if (!row.pick) continue
        picks.push({ matchId: match.id, pick: row.pick, ...extraPicks(match, row) })
        continue
      }

      if (row.home === '' || row.away === '') continue
      const homeScore = Number(row.home)
      const awayScore = Number(row.away)
      if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore > 99 || awayScore > 99) {
        setError('Scores must be whole numbers from 0 to 99.')
        return
      }
      picks.push({ matchId: match.id, homeScore, awayScore, ...extraPicks(match, row) })
    }

    if (picks.length === 0) {
      setError('Enter a prediction for at least one fixture.')
      return
    }

    setSaving(true)
    try {
      await submitPredictions({
        editionId: data.editionId,
        nickname: nickname.trim(),
        level: Number(level),
        picks,
        token: captcha.token,
      })
      setMessage(`Saved ${picks.length} ${picks.length === 1 ? 'prediction' : 'predictions'}. You can edit before the start.`)
      await queryClient.invalidateQueries({ queryKey: HOD_FAN_QUERY_KEY })
    } catch (submitError) {
      setError(submitError.message)
      captcha.reset()
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
        <h2 className="text-lg font-bold text-ink-900">{entered ? 'Your entry' : 'Join the league'}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {entered
            ? 'Your nickname is fixed for this edition. Ask an admin if it needs changing.'
            : 'A nickname and your level are all the leaderboard shows. No account, no email.'}
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Nickname</span>
            <input
              type="text"
              value={nickname}
              maxLength={20}
              readOnly={entered}
              onChange={(event) => setNickname(event.target.value)}
              className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-base text-ink read-only:bg-surface-low"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Level</span>
            <select
              value={level}
              disabled={entered}
              onChange={(event) => setLevel(event.target.value)}
              className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2.5 text-base text-ink disabled:bg-surface-low"
            >
              {PREDICTION_LEVELS.map((value) => (
                <option key={value} value={value}>
                  {value} Level
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {matches.length === 0 ? (
        <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
          No fixtures have been generated yet. Come back when the schedule is up.
        </p>
      ) : (
        <section className="flex flex-col gap-6">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-xl font-bold text-ink-900">Fixtures by sport</h2>
              <span className="text-xs text-ink-muted">
                {active ? `${active.total} fixtures · ${active.open} still open` : ''}
              </span>
            </div>
            <div
              role="tablist"
              aria-label="Sports"
              className="mt-3 flex snap-x gap-2 overflow-x-auto pb-1"
            >
              {sportTabs.map((tab) => {
                const selected = tab.id === active?.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSportId(tab.id)}
                    className={[
                      'flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                      selected
                        ? 'border-brand bg-brand text-white'
                        : 'border-hairline bg-surface text-ink hover:bg-surface-low',
                    ].join(' ')}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {tab.icon}
                    </span>
                    {tab.name}
                    <span
                      className={[
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                        selected ? 'bg-white/15 text-white' : 'bg-surface-low text-ink-muted',
                      ].join(' ')}
                    >
                      {tab.open}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {days.length === 0 ? (
            <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
              No fixtures for this sport yet.
            </p>
          ) : (
            days.map((group) => (
              <div key={group.key}>
                <DayHeading day={group.key} />
                <ul className="flex flex-col gap-2">
                  {group.matches.map((match) => {
                    const locked = lockReason(match, now)
                    const kind = kindOf(match)
                    const row = entries[match.id] ?? { home: '', away: '', pick: '' }
                    const home = teamsById.get(match.home_team_id)
                    const away = teamsById.get(match.away_team_id)
                    const mine = mineByMatch.get(match.id) ?? null
                    const points = match.status === 'final' ? predictionPoints(mine ?? {}, match, kind) : null
                    const finalPick = resultPick(match.home_score, match.away_score)
                    return (
                      <li
                        key={match.id}
                        id={match.id}
                        className={[
                          'scroll-mt-24 rounded-lg border bg-surface px-4 py-3 shadow-sm',
                          locked ? 'border-hairline opacity-90' : 'border-hairline',
                        ].join(' ')}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] uppercase tracking-[.05em] text-ink-muted">
                          <span>
                            {active?.name ? `${active.name} · ` : ''}
                            {stageLabel(match.stage, match.slot)}
                          </span>
                          <span>
                            {locked === 'final'
                              ? 'Final — predictions closed'
                              : locked === 'started'
                                ? 'Started — predictions closed'
                                : formatKickoff(match.starts_at)}
                          </span>
                        </div>

                        {kind === 'score' ? (
                          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                            <span className="min-w-0 truncate text-right text-sm font-semibold text-ink-900">
                              {teamName(home)}
                            </span>
                            <span className="flex items-center gap-1">
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max="99"
                                value={row.home}
                                disabled={Boolean(locked)}
                                aria-label={`${teamName(home)} score`}
                                onChange={(event) => setScore(match.id, 'home', event.target.value)}
                                className="h-11 w-12 rounded-md border border-hairline bg-surface text-center font-display text-lg font-bold text-ink-900 disabled:bg-surface-low"
                              />
                              <span className="text-ink-muted">–</span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                max="99"
                                value={row.away}
                                disabled={Boolean(locked)}
                                aria-label={`${teamName(away)} score`}
                                onChange={(event) => setScore(match.id, 'away', event.target.value)}
                                className="h-11 w-12 rounded-md border border-hairline bg-surface text-center font-display text-lg font-bold text-ink-900 disabled:bg-surface-low"
                              />
                            </span>
                            <span className="min-w-0 truncate text-sm font-semibold text-ink-900">
                              {teamName(away)}
                            </span>
                          </div>
                        ) : (
                          <div
                            role="group"
                            aria-label="Your pick"
                            className={
                              kind === 'winner'
                                ? 'mt-2 grid grid-cols-2 gap-2'
                                : 'mt-2 grid grid-cols-3 gap-2'
                            }
                          >
                            <PickButton
                              active={row.pick === 'home'}
                              disabled={Boolean(locked)}
                              onClick={() => setPick(match.id, 'home')}
                            >
                              {teamName(home)}
                            </PickButton>
                            {kind === 'outcome' && (
                              <PickButton
                                active={row.pick === 'draw'}
                                disabled={Boolean(locked)}
                                onClick={() => setPick(match.id, 'draw')}
                              >
                                Draw
                              </PickButton>
                            )}
                            <PickButton
                              active={row.pick === 'away'}
                              disabled={Boolean(locked)}
                              onClick={() => setPick(match.id, 'away')}
                            >
                              {teamName(away)}
                            </PickButton>
                          </div>
                        )}

                        {match.prediction_extras && (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                              First scorer
                              <select
                                value={row.scorerId ?? ''}
                                disabled={Boolean(locked)}
                                onChange={(event) => setExtra(match.id, 'scorerId', event.target.value)}
                                className="min-h-10 rounded-md border border-hairline bg-surface px-2 text-sm font-normal normal-case tracking-normal text-ink disabled:bg-surface-low"
                              >
                                <option value="">Not picked</option>
                                {[home, away].filter(Boolean).map((team) => (
                                  <optgroup key={team.id} label={teamName(team)}>
                                    {(team.players ?? []).map((player) => (
                                      <option key={player.id} value={player.id}>
                                        {player.full_name}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                              Red card shown?
                              <select
                                value={row.redCard ?? ''}
                                disabled={Boolean(locked)}
                                onChange={(event) => setExtra(match.id, 'redCard', event.target.value)}
                                className="min-h-10 rounded-md border border-hairline bg-surface px-2 text-sm font-normal normal-case tracking-normal text-ink disabled:bg-surface-low"
                              >
                                <option value="">Not picked</option>
                                <option value="yes">Yes</option>
                                <option value="no">No</option>
                              </select>
                            </label>
                            <p className="text-[11px] text-ink-muted sm:col-span-2">
                              Right first scorer +3, right card call +1. Both are optional.
                            </p>
                          </div>
                        )}

                        {locked === 'final' && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2 text-xs">
                            <span className="font-semibold text-ink-900">
                              {kind === 'score' ? (
                                <>
                                  Final {formatScore(match.home_score)} – {formatScore(match.away_score)}
                                  {match.home_pens != null && match.away_pens != null
                                    ? ` (${match.home_pens}–${match.away_pens} pens)`
                                    : ''}
                                </>
                              ) : (
                                <>Final — {outcomeText(finalPick, teamName(home), teamName(away))}</>
                              )}
                            </span>
                            <span className="flex items-center gap-2 text-ink-muted">
                              {mine ? (
                                <>
                                  <span>
                                    Your pick{' '}
                                    {kind === 'score'
                                      ? `${mine.home_score} – ${mine.away_score}`
                                      : outcomeText(mine.pick, teamName(home), teamName(away))}
                                  </span>
                                  <PointsChip points={points} />
                                </>
                              ) : (
                                <span>You did not predict this match</span>
                              )}
                              <Link
                                to={`/hod-games/match/${match.id}`}
                                className="font-semibold text-brand no-underline hover:text-brand-orange"
                              >
                                Match centre
                              </Link>
                            </span>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          )}
        </section>
      )}

      {captcha.enabled && <TurnstileWidget onToken={captcha.setToken} resetKey={captcha.resetKey} />}
      {error && <p className="text-sm text-danger">{error}</p>}
      {message && <p className="text-sm text-success">{message}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" loading={saving} disabled={matches.length === 0}>
          Save predictions
        </Button>
        <span className="text-xs text-ink-muted">
          One entry per device. A saved card can be edited until each match starts.
        </span>
      </div>

      <p className="text-xs text-ink-muted">
        <Link to="/hod-games/leaderboard" className="font-semibold text-brand no-underline hover:text-brand-orange">
          See the leaderboard
        </Link>
      </p>
    </form>
  )
}
