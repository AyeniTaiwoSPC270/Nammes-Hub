# Data inventory

What the database holds, why, and for how long. The user-facing version of this is `/privacy` — **if the two disagree,
this file is the one to fix**, because it is written against the schema.

PII class: **direct** (names a person), **indirect** (a row that only becomes personal when joined), **none**.

| Table / group | PII | Purpose | Lawful basis | Retention |
|---|---|---|---|---|
| `profiles` | direct — name, matric, email, avatar | Sign-in and department contact | Contract | While enrolled; nulled on erasure |
| `cgpa_*` results | direct — student id | The calculator and its record | Contract | While enrolled |
| `quiz_players`, `quiz_answers`, `quiz_submissions` | indirect — nickname plus session | Scores and history | Legitimate interests (fair play) | Kept; unlinked on erasure |
| `quiz_player_tokens`, `quiz_battle_ratings` | indirect — hashed device / tag | Rejoin and matchmaking | Legitimate interests | Hashes only, kept |
| `cbt_attempts` | direct — student id | Practice results, exam integrity | Legitimate interests | Kept for audit; unlinked on erasure |
| `hod_potm_ballots`, `hod_potm_votes`, `award votes` | indirect — hashed device | One vote per device, aggregate results | Consent | Aggregate kept |
| `page_views`, `page_views_daily`, `follow_scans`, `follow_link_clicks` | indirect — session, no identity | What is being used | Legitimate interests | Raw rows pruned; rollups kept |
| `funnel_events` | indirect — session visitor id, or a user id when signed in; one optional `page` label | Seven product moments (visit, outline, CGPA, quiz join/finish, CBT submit, award vote) so the team knows which step loses students | Legitimate interests | 13 months, pruned by `run_retention_sweep()` |
| `hub_feedback`, `contact` submissions | direct — whatever was typed | Answering the person | Consent | Until answered, then 12 months |
| `email_outbox` | direct — recipient address | Delivering mail already requested | Contract | Sent rows pruned |
| `audit_log` | direct — actor id | Accountability for admin actions | Legitimate interests | 12 months |
| `error_log` | indirect — scrubbed message | Diagnosing failures | Legitimate interests | 90 days |
| `merch_orders`, `merch_variants` | direct — name, phone, receipt path | Fulfilling an order | Contract | Receipts purged 60 days after close |
| `admin_*`, `hod_*` editorial tables | indirect — author id | Who changed what | Legitimate interests | Kept |
| Design presets (`*_looks`, `email_styles`) | none | Presentation | — | Kept |

## What is deliberately not stored

- **No password in readable form** — Supabase Auth holds a hash; nothing in `public` sees it.
- **No card or account numbers** — merch is a bank transfer, and the receipt is a photograph the student uploads.
- **No quiz question text in any search index** — questions are not public content.
- **No location, contacts or advertising identifiers.**

## Sentry

`src/lib/sentryScrub.js` runs on every event and breadcrumb in `beforeSend`: it removes `user`, `request.headers`,
`request.cookies` and `request.data`, and replaces emails, matric numbers, bearer tokens and JWTs with placeholders.
There is **no server-side Sentry SDK**, so no server event exists to scrub.

## Erasure and export

- **Erasure** is the `anonymise-user` action: personal fields are overwritten and rows unlinked, never deleted where a
  score has to stay auditable.
- **Export** is admin-triggered, not self-serve. A student asks in writing through `/contact`; an executive assembles
  the record. Self-serve export is a public endpoint holding a session, and the request volume does not justify that
  surface yet — recorded here as a decision, not an oversight.

## Status

- The `/privacy` page, the signup consent line and the footer link are in place.
- **Not enforced:** only merch receipt purge (60 days) runs on a schedule today. The other retention periods in this
  table are the intent; the sweep that enforces them belongs to the migration-hygiene plan and has not run.
- This is an engineering description, not legal advice. The association's advisor owns the legal position.
