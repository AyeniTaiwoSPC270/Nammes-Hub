# Runbook — email worker stalled

**Severity:** SEV-2 (messages delayed), SEV-1 if a time-critical notice is blocked.

## Symptoms

- Broadcasts, reminders or contact alerts are queued but not delivered.
- `email_outbox` grows and rows stay `pending`.
- Resend dashboard shows no recent sends.

## Confirm in 2 minutes

1. Owner SQL:
   ```sql
   select status, count(*) from public.email_outbox group by status;
   select id, status, attempts, next_attempt_at, dedupe_key
   from public.email_outbox where status = 'pending'
   order by next_attempt_at limit 10;
   ```
2. Are the rows due? A future `next_attempt_at` is the backoff working, not a stall.
3. Vercel logs for `email-worker`: authentication failures (401) mean the signed request is wrong, not Resend.
4. Resend dashboard/status: API key revoked, domain unverified, or provider outage.

## Mitigate

- **Signed request failing:** check that `WEBHOOK_SECRET` matches on both sides; redeploy after rotating.
- **Provider outage:** nothing to fix in code; wait and let the retry backoff work.
- **Poison message repeating:** identify the `dedupe_key`, read the error, and either fix the template or
  mark that one row `failed`; do not delete the queue.
- **Chronically failing after max attempts:** the worker marks them failed and logs one error. Re-enqueue
  deliberately after the cause is fixed; never bulk-update status without a reason.

## Comms

If a scheduled reminder was missed, tell the affected group the new time.

## Escalate

Owner, then Resend support for domain/account issues.

## After

Postmortem if a time-critical notice was missed. Add a test if the failure was in template rendering or
the worker's claim path.
