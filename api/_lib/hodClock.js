// The match clock. Pure, no `window`, no Supabase: the desk writes the four columns, and every screen —
// the live strip, the match centre, the desk itself — reads the same number out of here.
//
// Elapsed time is never stored, only banked. `clock_offset_seconds` is the period time accumulated before
// the current run and `clock_started_at` is when that run began, so pausing banks the difference and
// resuming starts a new one. A stored ticker would have to be written by somebody, and a browser tab is
// throttled the moment it is backgrounded.

export const MAX_PERIODS = 6
export const MAX_MINUTES = 120
export const MAX_ADDED_MINUTES = 30

export const DEFAULT_CLOCK = { periods: 0, minutes: 0 }

const clampInt = (value, min, max, fallback = min) => {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return fallback
  return Math.max(min, Math.min(max, number))
}

/** A sport's clock rules. Zero periods means no clock, which is a real answer: volleyball and chess. */
export function sanitizeClock(input) {
  const source = input && typeof input === 'object' ? input : {}
  const periods = clampInt(source.periods ?? source.clock_periods, 0, MAX_PERIODS, 0)
  if (periods === 0) return { ...DEFAULT_CLOCK }
  // A period count with no length is a half-set clock, not a one-minute period: fall back to the ordinary
  // football half rather than showing a sporting event that ends after sixty seconds.
  const raw = Number(source.minutes ?? source.clock_minutes)
  const minutes = Number.isFinite(raw) && raw > 0 ? clampInt(raw, 1, MAX_MINUTES) : 45
  return { periods, minutes }
}

export function clockConfig(sport) {
  return sanitizeClock({
    periods: sport?.clock_periods,
    minutes: sport?.clock_minutes,
  })
}

/** '1st half' / 'Q3' / 'Period 2'. Derived from the count, so no sport needs a second label column. */
export function periodLabel(periods, period) {
  if (!periods) return ''
  if (periods === 2) return period === 1 ? '1st half' : '2nd half'
  if (periods === 4) return `Q${period}`
  return `Period ${period}`
}

/** '12:04'. Minutes are not padded, seconds are: 4:05 reads as broadcast time, 04:05 does not. */
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function elapsedFor(match, now) {
  const banked = Math.max(0, Number(match?.clock_offset_seconds) || 0)
  if (!match?.clock_running || !match?.clock_started_at) return banked
  const started = new Date(match.clock_started_at).getTime()
  if (!Number.isFinite(started)) return banked
  return banked + Math.max(0, Math.floor((now - started) / 1000))
}

/**
 * Everything a screen needs about one match's clock.
 *
 * `phase` is 'off' (the sport has no clock), 'ready' (not started), 'running', 'paused' or 'final'. A final
 * match always reads full time regardless of where the desk left the clock, because the score is the record
 * and a stopped at 63:11 clock is not a state anyone should see on a finished match.
 */
export function clockState({ match, sport, now = Date.now() } = {}) {
  const { periods, minutes } = clockConfig(sport)
  if (!periods || !minutes) {
    return { enabled: false, phase: 'off', label: null, shortLabel: null, minute: null }
  }

  const periodSeconds = minutes * 60
  const addedMinutes = clampInt(match?.clock_added_minutes, 0, MAX_ADDED_MINUTES, 0)
  const period = clampInt(match?.clock_period, 1, periods, 1)
  const elapsedSeconds = elapsedFor(match, now)
  const started = Boolean(match?.clock_started_at) || elapsedSeconds > 0
  const running = Boolean(match?.clock_running) && match?.status !== 'final'

  if (match?.status === 'final') {
    return {
      enabled: true,
      phase: 'final',
      periods,
      minutes,
      period,
      periodLabel: periodLabel(periods, period),
      periodSeconds,
      elapsedSeconds,
      remainingSeconds: periodSeconds - elapsedSeconds,
      addedMinutes,
      label: 'Full time',
      shortLabel: 'Full time',
      minute: minutes,
    }
  }

  const label = !started
    ? null
    : elapsedSeconds > periodSeconds + addedMinutes * 60
      // A clock left running after the period should not reach triple figures on the projector; it holds at
      // "45:00 +2" until the desk advances the period.
      ? `${formatClock(periodSeconds)}${addedMinutes ? ` +${addedMinutes}` : ''}`
      : `${formatClock(elapsedSeconds)}${addedMinutes ? ` +${addedMinutes}` : ''}`

  return {
    enabled: true,
    phase: !started ? 'ready' : running ? 'running' : 'paused',
    periods,
    minutes,
    period,
    periodLabel: periodLabel(periods, period),
    periodSeconds,
    elapsedSeconds: Math.min(
      elapsedSeconds,
      periodSeconds + addedMinutes * 60,
    ),
    remainingSeconds: periodSeconds - elapsedSeconds,
    addedMinutes,
    label,
    shortLabel: label ? `${label}${running ? '' : ' · paused'}` : null,
    // What a new event's minute defaults to. With no clock the desk types its own.
    minute: Math.max(1, Math.min(200, Math.floor(elapsedSeconds / 60) + 1)),
  }
}

const isoOf = (now) => new Date(now).toISOString()

/** Start the first run, or resume after a pause. The banked offset is left alone. */
export function startPatch(match, now = Date.now()) {
  if (match?.clock_running) return null
  return { clock_running: true, clock_started_at: isoOf(now) }
}

/** Bank the current run and stop. A pause on a stopped clock is a no-op, not an error. */
export function pausePatch(match, now = Date.now()) {
  if (!match?.clock_running) return null
  return {
    clock_running: false,
    clock_started_at: null,
    clock_offset_seconds: elapsedFor(match, now),
  }
}

/**
 * Move to the next period: the offset resets because the clock restarts at 0:00, and the running state is
 * carried over so an admin does not have to press start twice at half-time in front of a crowd.
 * Null at the last period — extra time is the last period running long, not a new one.
 */
export function nextPeriodPatch(match, sport, now = Date.now()) {
  const { periods } = clockConfig(sport)
  const period = Number(match?.clock_period) || 1
  if (!periods || period >= periods) return null
  const running = Boolean(match?.clock_running)
  return {
    clock_period: period + 1,
    clock_offset_seconds: 0,
    clock_started_at: running ? isoOf(now) : null,
    clock_running: running,
    clock_added_minutes: 0,
  }
}

/** Back to 0:00 of period 1, stopped. Used when a match is corrected or replayed. */
export function resetClockPatch() {
  return {
    clock_period: 1,
    clock_offset_seconds: 0,
    clock_started_at: null,
    clock_running: false,
    clock_added_minutes: 0,
  }
}
