# Runbook — CBT degraded or failing

**Severity:** SEV-1 during an exam window; SEV-2 otherwise.

## Symptoms

- Exam start or submit returns 500/409 for many students.
- Answers save but the attempt does not complete.
- The CBT pages load slowly or time out.

## Confirm in 2 minutes

1. `/api/health` and Vercel function logs filtered to `cbt` / `quiz-cbt`.
2. Sentry: one error repeated across students, or a single student's bad state?
3. Owner SQL:
   ```sql
   select count(*) filter (where submitted_at is null) as open,
          count(*) filter (where submitted_at is not null) as submitted
   from public.cbt_attempts
   where exam_id = '<EXAM_ID>';
   ```
4. Is the `feature_flags` row `cbt_enabled` still true? (It is read by the UI gate.)

## Mitigate

- **A single broken submission:** the attempt is resumable; ask the student to reload. Do not delete the
  attempt.
- **Systemic submit failure:** if answers are still saving, extend the window and publish the extension.
  If saving is failing, pause new starts (`update public.feature_flags set enabled = false where key =
  'cbt_enabled'`), fix, then turn it back on.
- **Bad deploy:** roll back to the previous deployment.
- Do not edit an applied migration; forward-fix.

## Comms

Immediately post: "CBT is having a technical issue. Do not close your tab; your answers are saved. We will
announce the new window." Update within 15 minutes even if there is no news.

## Escalate

Owner immediately. Exam officer for the academic decision about time. Supabase support only for database
unavailability.

## After

Mandatory postmortem for any exam-window SEV-1 within 72 hours. Record the exact window and students
affected, and add a regression test for the failure path.
