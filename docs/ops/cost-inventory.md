# Cost inventory

Every service is on a free tier and **no payment method is on file anywhere**. That is deliberate: without a card, a
limit hit degrades the service instead of producing an invoice. The rule for every row is therefore the same — at 90%,
degrade something, never buy.

| Service | Free cap | What happens at the cap | 80% (watch) | 90% (act) |
|---|---|---|---|---|
| Resend | 3,000 emails / month | Sends start failing | Resend dashboard email alert | Worker pauses itself at `EMAIL_MONTHLY_CAP` (2,800) |
| Upstash Redis | 10,000 commands / day | Rate limiting and the quiz-open cache stop counting | Dashboard glance, first Monday | Rate limiter fails open, so the site stays up; the cache is a pure loss and can be left off |
| Sentry | 5,000 errors / month | Events stop being recorded | 80% quota alert (set in Sentry) | Error reporting goes quiet; the site is unaffected |
| Supabase (free) | 500 MB database, 5 GB egress | Writes fail when the database is full | Usage email alert | Retention sweep plus deleting old backups; never a plan upgrade |
| Supabase Storage | 1 GB | Uploads fail | — | Purge old merch receipts (60-day rule) |
| Vercel Hobby | 100 GB bandwidth, 12 function slots | Deployments and functions are throttled | Usage alerts on | Reduce the heaviest asset; there is no slot left to remove |
| UptimeRobot | 50 monitors, 5-minute checks | Monitoring stops | — | It is one monitor |
| Telegram | Free | — | — | — |
| GitHub Actions | Free for a public repo | — | — | — |

## How this file is kept honest

- The owner updates the "what happens" column only after seeing it happen or reading it in the provider's docs — a
  guess written as a fact is how a team discovers the real limit during an incident.
- The monthly cost note in `ADMIN.md` records the highest usage item and whether anything was degraded.
- No row may ever read "upgrade", "top up" or "add a card". Spending is not an available action for this system.
