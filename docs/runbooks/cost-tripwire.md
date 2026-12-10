# Cost tripwire

What to do when a free tier is nearly used up. The order is fixed: **degrade a non-critical thing, tell the owner,
never pay.**

## The rules

1. **Nothing user-facing is paused before something internal is.** A stopped rollup is invisible; a stopped exam
   reminder is not.
2. **A pause is written down here and in `ADMIN.md` before it is applied**, so the next person knows why the job is
   quiet.
3. **Restoring is a date, not a feeling.** A paused job restarts when the month rolls over, or when the owner says the
   usage is back under 80%.

## At 90% of a cap

| Cap | Pause first | Do not pause | Restart |
|---|---|---|---|
| Resend emails | Broadcasts. Transactional mail (welcome, receipts, reminders) keeps running because it is a handful a day | Anything a student is waiting for | `EMAIL_QUOTA_PAUSED` back to unset on the 1st |
| Supabase storage | Merch receipt uploads are the newest large files; purge closed orders past 60 days | Quiz images for an open game | After the purge |
| Supabase database | Retention sweep first, then old `email_outbox` rows | Writes | After the sweep |
| Upstash commands | The quiz-open cache (3-second entries are the cheapest thing to lose) | Rate limiting — it fails open on its own | Next day |
| Vercel bandwidth | Large images in news/events posts | The app itself | After the next image is compressed |

## The email pause, concretely

- **Automatic:** with `EMAIL_MONTHLY_CAP=2800` in Vercel, `api/_lib/emailQuota.js` counts `email_outbox` rows whose
  `sent_at` falls in the current UTC month. At the cap the worker answers `{ paused: true }` and claims nothing, so
  queued email waits rather than failing.
- **Manual:** `EMAIL_QUOTA_PAUSED=true` stops the queue immediately, cap or no cap.
- **Month-to-date count, by hand:**

  ```sql
  select count(*) from public.email_outbox
  where sent_at >= date_trunc('month', now() at time zone 'utc');
  ```

- **Resume:** unset `EMAIL_QUOTA_PAUSED` and, at the start of a new month, nothing else is needed — the counter looks at
  the current month by itself.

## Who is told

One Telegram message to the ops group, sent by the same bot as the SLO alerts
(`api/_lib/telegram.js`, tested with `POST /api/system?action=alert-test`). The manual pause has no message of its own;
whoever flips it says so in the ops group.

## Known limits

- **The counter counts `sent_at`, not what Resend billed.** A send Resend accepted but our row failed to stamp is
  invisible here, so the cap is set 200 below the provider's, not at it.
- **Nothing enforces the other rows automatically.** They are a checklist for the person who reads the alert, which is
  why the 80% alerts matter more than the 90% action.
