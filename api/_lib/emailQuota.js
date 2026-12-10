// The email cap, as code rather than a dashboard somebody remembers to read.
//
// Resend's free tier is 3,000 emails a month and there is no card on file, so the failure mode without this is not an
// invoice — it is a send that starts returning errors mid-broadcast, after half the recipients already got one. A pause
// at 2,800 leaves room to finish the batch in flight and tell the owner what happened.
export const DEFAULT_MONTHLY_CAP = 2800

/** First instant of the current UTC month. Resend counts in UTC, so the counter has to as well. */
export function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
}

/**
 * `sentThisMonth >= cap` pauses. Equality counts: the cap exists to stop before the provider's hard limit, and the
 * email that takes you to exactly the cap is the last safe one.
 */
export function shouldPause(sentThisMonth, cap = DEFAULT_MONTHLY_CAP) {
  if (!Number.isFinite(cap) || cap <= 0) return false
  return Number(sentThisMonth) >= cap
}

/** The month-to-date count, one head-only query. A failure reads as 0: a broken counter must not stop the queue. */
export async function countSentThisMonth(supabaseAdmin, now = new Date()) {
  const { count, error } = await supabaseAdmin
    .from('email_outbox')
    .select('id', { head: true, count: 'exact' })
    .gte('sent_at', monthStart(now))
    .not('sent_at', 'is', null)
  if (error) {
    console.warn('[email-quota] could not count this month; assuming no sends', error.message)
    return 0
  }
  return count ?? 0
}

/**
 * The decision the worker makes before claiming work. `manual` is the kill switch; `cap` is opt-in so a development
 * machine and the test suite never depend on a database count.
 */
export async function quotaState({ supabaseAdmin, now = new Date(), env = process.env, count = countSentThisMonth } = {}) {
  if (env.EMAIL_QUOTA_PAUSED === 'true') return { paused: true, reason: 'paused by EMAIL_QUOTA_PAUSED', sent: null }

  const cap = Number(env.EMAIL_MONTHLY_CAP ?? 0)
  if (!cap) return { paused: false, reason: 'no cap configured', sent: null }

  const sent = await count(supabaseAdmin, now)
  return { paused: shouldPause(sent, cap), reason: `cap ${cap}`, sent, cap }
}
