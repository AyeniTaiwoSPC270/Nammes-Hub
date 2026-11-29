// HOD Games time. Every kick-off is rendered in Africa/Lagos, never the viewer's timezone: a student
// abroad should read the same kick-off as the player at the venue. Vercel runs UTC, so "today" is read
// out of Intl rather than off the host clock — the two disagree for an hour a day around midnight.
//
// Edition dates are `date` columns and arrive as 'YYYY-MM-DD'. They are parsed as plain y/m/d numbers,
// never `new Date('2026-11-30')`, which is UTC midnight and reads back as the 29th west of Greenwich.

export const LAGOS = 'Africa/Lagos'

const DAY_MS = 86400000

function partsInLagos(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: LAGOS,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    // h23, not hour12:false: some ICU builds render midnight as 24:00 under the latter.
    hourCycle: 'h23',
  })
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]))
  return parts
}

/** 'YYYY-MM-DD' in Lagos, which is the key a date column and a kick-off can be compared on. */
export function lagosDayKey(value) {
  const parts = partsInLagos(value)
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : null
}

/** '1 Dec, 10:00' in Lagos. An untimed fixture says so rather than inventing a midnight. */
export function formatKickoff(value, label = 'Kick-off') {
  if (!value) return `${label} TBC`
  const parts = partsInLagos(value)
  if (!parts) return `${label} TBC`
  return `${Number(parts.day)} ${monthShort(Number(parts.month))}, ${parts.hour}:${parts.minute}`
}

/** '10:00', for a row that already shows its date. */
export function formatKickoffTime(value) {
  if (!value) return 'TBC'
  const parts = partsInLagos(value)
  return parts ? `${parts.hour}:${parts.minute}` : 'TBC'
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function monthShort(index) {
  return MONTHS[index - 1] ?? ''
}

function parseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''))
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function dayKeyToUtc(key) {
  return parseDay(key)
}

/**
 * 'Day 2 of 4' for a live edition, with the edges made explicit.
 *
 * `state` is 'before' | 'during' | 'after' | 'unknown'. The page needs to tell "starts tomorrow" from
 * "day 1" and from "the final was yesterday"; clamping every case to Day 1 of 1 would claim the games
 * are on when they are not.
 */
export function editionProgress(startsOn, endsOn, now = new Date()) {
  const start = parseDay(startsOn)
  const end = parseDay(endsOn)
  const today = dayKeyToUtc(lagosDayKey(now))
  if (start == null || end == null || today == null || end < start) {
    return { state: 'unknown', day: null, total: null }
  }
  const total = Math.round((end - start) / DAY_MS) + 1
  const offset = Math.round((today - start) / DAY_MS)
  if (offset < 0) return { state: 'before', day: null, total, daysUntil: -offset }
  if (offset >= total) return { state: 'after', day: null, total, daysSince: offset - total + 1 }
  return { state: 'during', day: offset + 1, total }
}

/** '30 Nov – 6 Dec 2026', or one date when the edition is a single day. */
export function formatEditionDates(startsOn, endsOn) {
  const start = parseDay(startsOn)
  const end = parseDay(endsOn)
  if (start == null && end == null) return 'Dates to be confirmed'

  const label = (ms) => {
    const date = new Date(ms)
    return `${date.getUTCDate()} ${monthShort(date.getUTCMonth() + 1)}`
  }
  const year = (ms) => new Date(ms).getUTCFullYear()

  if (start == null) return `Ends ${label(end)} ${year(end)}`
  if (end == null) return `From ${label(start)} ${year(start)}`
  if (start === end) return `${label(start)} ${year(start)}`
  const sameYear = year(start) === year(end)
  return `${label(start)}${sameYear ? '' : ` ${year(start)}`} – ${label(end)} ${year(end)}`
}

/** A sidebar date: 'Fri 5 Dec'. */
export function formatLongDay(value) {
  if (!value) return 'Date TBC'
  const parts = partsInLagos(value)
  if (!parts) return 'Date TBC'
  const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, weekday: 'short' }).format(new Date(value))
  return `${weekday} ${Number(parts.day)} ${monthShort(Number(parts.month))}`
}

export function isToday(value, now = new Date()) {
  const key = lagosDayKey(value)
  return Boolean(key && key === lagosDayKey(now))
}

/** A day's fixtures, or today's when no kick-off exists yet. */
export function dayKeyOfMatch(match) {
  return lagosDayKey(match.starts_at)
}

/** Move a 'YYYY-MM-DD' key by whole days, without touching the host timezone. */
export function shiftDayKey(key, days) {
  const ms = dayKeyToUtc(key)
  if (ms == null) return key
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10)
}

/** The value a `<input type="datetime-local">` expects, in Lagos. */
export function formatDateTimeLocal(value) {
  if (!value) return ''
  const parts = partsInLagos(value)
  return parts ? `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}` : ''
}

/**
 * A Lagos wall-clock value from `datetime-local` to the timestamptz Postgres stores. Lagos is UTC+1
 * with no daylight saving, so the offset is a fixed fact rather than something to look up.
 */
export function lagosInputToIso(value) {
  if (!value) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!match) return null
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00+01:00`
}

/** 'Fri 5 Dec' for a date-only key, without re-parsing it through UTC midnight by accident. */
export function formatDayKey(key) {
  const ms = dayKeyToUtc(key)
  if (ms == null) return 'Date TBC'
  const date = new Date(ms)
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getUTCDay()]
  return `${weekday} ${date.getUTCDate()} ${monthShort(date.getUTCMonth() + 1)}`
}
