# Executive handover checklist

Run this at **every** change of executive, in the August and January windows. The goal is that the incoming owner can
run the Hub alone for a week without learning production by accident. One named exec owns this checklist and books
the sessions; write their name on the sign-off page.

Everything here is a click-path or a conversation. Nothing in it needs a terminal except the optional last section.
The reference is `ADMIN.md`: this page links to it rather than repeating it.

## Before you start

- [ ] **Verify the guide matches reality.** The incoming exec follows "Start here" in `ADMIN.md` click by click on
  **staging** with their own admin account. Anything that has drifted gets fixed in `ADMIN.md` in the same sitting, and
  the "last verified" date is written at the top. *This is the first item because the guide rots faster than the code.*
- [ ] Book two sessions with the outgoing exec: one for content and people, one for emergencies (about an hour each).
- [ ] Decide the date the owner role moves. Do not move it during an exam window (see **Exam Week** in `ADMIN.md`).

## Outgoing exec

Leave nothing half-done for someone who cannot ask you what it was.

- [ ] **Clear the queues.** Nothing pending in **Reviews**, **Submissions**, **Messages**, or in **Forms** responses that
  need an answer. Anything you cannot finish gets a one-line note on this page.
- [ ] **Check the award season.** If one is running, write down which phase it is in and what the next step is. Never
  hand over a half-curated shortlist without saying so.
- [ ] **Check Broadcasts → Drafts.** Send or delete each draft. A draft nobody remembers is a future mistake.
- [ ] **Check merch and CBT.** Any open merch drop, unpaid order or pending CBT question bank is listed with its state.
- [ ] **Write the last cost note** (Cost and quotas in `ADMIN.md`) and note the last time a backup ran and a restore was
  rehearsed.
- [ ] **Write down what is unusual.** Anything the current switches (**System → Switches**) have turned off, and why.
- [ ] Update the contact table in `ADMIN.md` §4 with the new exec's name and phone.

## Incoming exec

### 1. Read (60–90 minutes)

- [ ] Read `ADMIN.md` end to end: "Start here" first, then skim the appendix so you know what is in it.
- [ ] Read the runbook titles in `docs/runbooks/` and open `site-down.md` and `cbt-degraded.md` properly.

### 2. Shadow (one real task of each kind)

Do these with the outgoing exec watching, on the live site, not staging.

- [ ] **Content:** publish one real news item or event and see it through **Reviews**.
- [ ] **People:** approve or reject one student **Submission**, and read one **Message**.
- [ ] **Emergency:** the outgoing exec flips one **Switch** off and on again while you watch, then walks you through the
  matching runbook's *Confirm in 2 minutes* part.

### 3. Accounts

Transfer each of these, and **reset two-factor in person**, with the new person holding their own device. Do not send a
code, a recovery key or a password by message or email.

| Account | What it runs | Done |
|---|---|:-:|
| GitHub (the repository) | Code, pull requests, CI, Dependabot | [ ] |
| Vercel | Hosting, deployments, rollback, environment variables | [ ] |
| Supabase (production and staging) | The database, storage, auth, backups | [ ] |
| Resend | Outgoing email | [ ] |
| Sentry | Error and speed reports | [ ] |
| Upstash | The rate-limit store | [ ] |
| Cloudflare Turnstile | The bot check on public forms | [ ] |
| UptimeRobot | The `/api/health` check | [ ] |
| Telegram alert chat | Where alerts arrive | [ ] |
| Google Search Console | Search listing and sitemap | [ ] |
| The domain registrar | The Hub's address | [ ] |

- [ ] **Secrets travel through the password manager only.** Make a shared vault entry for each secret in **Key rotation**
  (`ADMIN.md`); nothing is emailed, messaged or written in a document.
- [ ] **Rotate the secrets the outgoing exec could see** on the next 90-day rotation, or straight away if they are not
  staying on the team. The owner role moving does not change what an old laptop remembers.

### 4. Move the owner role

- [ ] The outgoing owner signs in, opens **Manage Users**, and uses **transfer ownership** to the incoming exec, with
  the incoming exec in the room.
- [ ] The incoming exec signs out and back in, and confirms **System**, **Reviews** and **Switches** now open.
- [ ] The outgoing exec confirms they are now an ordinary admin, or remove them from **Users** if they are leaving.

### 5. Walk through (as the new owner)

- [ ] Post a test **news** item and approve it in **Reviews**, then delete it.
- [ ] Send a test **broadcast to yourself only**. Check how it looks on a phone.
- [ ] Open **CBT Exams** and confirm a practice exam opens for a student account.
- [ ] Open `/api/health` and read the **System → Activity** tab, so neither is a surprise during an incident.
- [ ] Turn on **two-factor login** for your own account under **Security**.
- [ ] Save the new contact table somewhere that is not this repository.

## Optional: the engineering handover

Only if the person is also taking over the code. Run through the appendix of `ADMIN.md`: Staging, Rate limits,
Reliability, Key rotation, and `docs/ops/program-status-2026-12-12.md` for what is and is not finished.

## Sign-off (print this page)

| | |
|---|---|
| Session | August / January ______ |
| Date | ____ / ____ / ________ |
| Guide verified on staging by | ______________________  date ____________ |
| Outgoing owner | ______________________  signature ______________ |
| Incoming owner | ______________________  signature ______________ |
| Checklist owner | ______________________  signature ______________ |
| Things left open (and who has them) | ____________________________________________ |
