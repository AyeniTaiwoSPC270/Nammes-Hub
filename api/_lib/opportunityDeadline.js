// Whether an opportunity is still open, and how long is left.
//
// `opportunities.deadline` is a `date`, and a date has no timezone: "31 December" is the whole of
// that day. This module is the one place that decides when that day starts and ends, and it decides
// in Lagos time, because the department and every student reading the page are there. Vercel runs
// UTC, so `new Date()` on the server is five hours behind the room for part of every day -- an
// opportunity that closes today would read as closed from 23:00 Lagos onward, and one that closed
// yesterday would stay listed until 01:00.
//
// Pure and shared by the browser (the list page, the listing page) and the handlers (previews,
// public search), per the api/_lib rule. No `window`, no Supabase, no Node built-ins.
//
// Spec: docs/superpowers/specs/2026-12-11-opportunity-listings-design.md

const LAGOS = 'Africa/Lagos'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const DAY_MS = 86400000

/**
 * Lagos calendar day for an instant, as `YYYY-MM-DD`.
 *
 * Read out of `Intl` rather than off the host clock: the formatting parts are pinned to
 * Africa/Lagos, so the answer is the same wherever the code runs.
 */
export function todayKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: LAGOS,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (type) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/**
 * The `YYYY-MM-DD` part of a value, or null when it is not a day.
 *
 * A `date` column comes back as a bare day, but a hand-edited value or a timestamp must not be
 * turned into a different day by a timezone, so only the leading calendar day is ever read.
 */
export function dayKeyOf(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? '').trim())
  if (!match) return null
  const [, year, month, day] = match
  const monthIndex = Number(month)
  if (monthIndex < 1 || monthIndex > 12) return null
  if (Number(day) < 1 || Number(day) > 31) return null
  return `${year}-${month}-${day}`
}

/**
 * Whole days from the epoch, built from components.
 *
 * `new Date('2026-10-05')` is UTC midnight and reads back as the 4th with a negative offset; this
 * only ever compares one UTC midnight against another, so the subtraction is exact and no viewer's
 * timezone enters the answer. (Same lesson as api/_lib/calendarDates.js.)
 */
export function dayNumber(key) {
  const day = dayKeyOf(key)
  if (!day) return null
  const [year, month, date] = day.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, date) / DAY_MS)
}

/** Days from `today` until `deadline`; 0 is the deadline day itself, negative is past it. */
export function daysLeft(deadline, today = todayKey()) {
  const target = dayNumber(deadline)
  const start = dayNumber(today)
  if (target === null || start === null) return null
  return target - start
}

/**
 * Open through the whole of the deadline date, closed from the next day. An unreadable deadline is
 * closed: a row that cannot be dated cannot be said to be accepting applications.
 */
export function isOpen(deadline, today = todayKey()) {
  const remaining = daysLeft(deadline, today)
  return remaining !== null && remaining >= 0
}

/** "31 December 2026", built from the parts so no timezone can move it. */
export function formatDeadline(deadline) {
  const day = dayKeyOf(deadline)
  if (!day) return ''
  const [year, month, date] = day.split('-').map(Number)
  return `${date} ${MONTHS[month - 1]} ${year}`
}

/** "20 days left", "1 day left", "Closes today", or "Closed". */
export function remainingLabel(deadline, today = todayKey()) {
  const remaining = daysLeft(deadline, today)
  if (remaining === null) return ''
  if (remaining < 0) return 'Closed'
  if (remaining === 0) return 'Closes today'
  return `${remaining} ${remaining === 1 ? 'day' : 'days'} left`
}

/** "31 December 2026 · 20 days left" -- the one readable deadline line both pages use. */
export function deadlineLine(deadline, today = todayKey()) {
  const day = formatDeadline(deadline)
  const remaining = remainingLabel(deadline, today)
  if (!day) return remaining
  return remaining ? `${day} · ${remaining}` : day
}

/** One URL per listing. `id` is the readable key the admin form already generates. */
export function opportunityPath(id) {
  return `/opportunities/${encodeURIComponent(String(id ?? ''))}`
}
