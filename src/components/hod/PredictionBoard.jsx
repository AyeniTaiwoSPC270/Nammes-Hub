import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../ui/Button'
import TurnstileWidget, { useTurnstile } from '../TurnstileWidget'
import { HOD_FAN_QUERY_KEY, submitPredictions } from '../../data/hodFan'
import { PREDICTION_LEVELS } from '../../../api/_lib/hodFan.js'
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

function DayHeading({ day }) {
  return (
    <h3 className="mb-2 text-xs font-bold uppercase tracking-[.06em] text-orange-600">
      {day === NO_TIME ? 'No kick-off time yet' : formatDayKey(day)}
    </h3>
  )
}

export default function PredictionBoard({ data }) {
  const queryClient = useQueryClient()
  const captcha = useTurnstile()
  const now = Date.now()

  const [nickname, setNickname] = useState(data.nickname ?? '')
  const [level, setLevel] = useState(data.level ?? PREDICTION_LEVELS[0])
  const [scores, setScores] = useState(() => {
    const initial = {}
    for (const pick of data.mine ?? []) {
      initial[pick.match_id] = { home: String(pick.home_score), away: String(pick.away_score) }
    }
    return initial
  })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const entered = Boolean(data.nickname)

  const teamsById = useMemo(() => new Map((data.teams ?? []).map((team) => [team.id, team])), [data.teams])
  const sportsById = useMemo(() => new Map((data.sports ?? []).map((sport) => [sport.id, sport])), [data.sports])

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

  const days = useMemo(() => {
    const groups = []
    for (const match of matches) {
      const key = lagosDayKey(match.starts_at) ?? NO_TIME
      let group = groups.find((entry) => entry.key === key)
      if (!group) {
        group = { key, matches: [] }
        groups.push(group)
      }
      group.matches.push(match)
    }
    return groups
  }, [matches])

  function setScore(matchId, side, value) {
    const digits = value.replace(/[^\d]/g, '').slice(0, 2)
    setScores((previous) => ({
      ...previous,
      [matchId]: { home: previous[matchId]?.home ?? '', away: previous[matchId]?.away ?? '', [side]: digits },
    }))
  }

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
      const row = scores[match.id]
      if (!row || row.home === '' || row.away === '') continue
      const homeScore = Number(row.home)
      const awayScore = Number(row.away)
      if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore > 99 || awayScore > 99) {
        setError('Scores must be whole numbers from 0 to 99.')
        return
      }
      picks.push({ matchId: match.id, homeScore, awayScore })
    }

    if (picks.length === 0) {
      setError('Enter a score for at least one fixture.')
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
      setMessage(`Saved ${picks.length} ${picks.length === 1 ? 'prediction' : 'predictions'}. You can edit before kick-off.`)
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

      <section className="flex flex-col gap-6">
        {days.length === 0 ? (
          <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">
            No fixtures have been generated yet. Come back when the schedule is up.
          </p>
        ) : (
          days.map((group) => (
            <div key={group.key}>
              <DayHeading day={group.key} />
              <ul className="flex flex-col gap-2">
                {group.matches.map((match) => {
                  const locked = lockReason(match, now)
                  const row = scores[match.id] ?? { home: '', away: '' }
                  const home = teamsById.get(match.home_team_id)
                  const away = teamsById.get(match.away_team_id)
                  const sport = sportsById.get(match.sport_id)
                  return (
                    <li
                      key={match.id}
                      id={match.id}
                      className={[
                        'scroll-mt-24 rounded-lg border bg-surface px-4 py-3 shadow-sm',
                        locked ? 'border-hairline opacity-80' : 'border-hairline',
                      ].join(' ')}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] uppercase tracking-[.05em] text-ink-muted">
                        <span>
                          {sport?.name ? `${sport.name} · ` : ''}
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
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      {captcha.enabled && <TurnstileWidget onToken={captcha.setToken} resetKey={captcha.resetKey} />}
      {error && <p className="text-sm text-danger">{error}</p>}
      {message && <p className="text-sm text-success">{message}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" loading={saving} disabled={matches.length === 0}>
          Save predictions
        </Button>
        <span className="text-xs text-ink-muted">
          One entry per device. A saved card can be edited until each kick-off.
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
