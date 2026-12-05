# 0002 — Email outbox and worker

**Status:** accepted · **Date:** 2026-11-09

## Context

Sending mail inline in a request makes the request as slow and as fragile as the mail provider. The repo
already stores rendered HTML in `email_outbox` and drains it out of band: `api/_lib/handlers/email-worker.js`
claims a batch with `claim_email_batch`, sends through Resend, and retries failed rows with a growing delay
until `MAX_ATTEMPTS`. The worker is reached through `/api/email-worker`, which `vercel.json` rewrites to
`/api/system?action=email-worker`, and the database calls it on a signed schedule.

## Decision

Producers never send mail. They insert a row into `email_outbox` containing the final rendered HTML and a
unique `dedupe_key`, and the worker sends it later. Multi-recipient producers append the recipient address to
the key, because `dedupe_key` is unique and the queue upserts with `ignoreDuplicates` — a key without the
address collapses the fan-out to one row and silently skips everyone else.

## Consequences

- A slow or failing provider cannot fail the user's action; the request returns after the insert.
- Retries, backoff and the failed-attempt log are handled in one place.
- Delivery is eventually consistent: a queued mail is not proof it was sent.
- A duplicate key is the idempotency guard, so key design is part of correctness, not a detail.
