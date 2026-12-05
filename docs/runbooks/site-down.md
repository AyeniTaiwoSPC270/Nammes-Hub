# Runbook — site down

**Severity:** SEV-1. Students cannot load the Hub at all.

## Symptoms

- `nammeshub.com.ng` returns 5xx, a Vercel error page, or does not resolve.
- `/api/health` is unreachable or reports a failing dependency.
- Multiple reports in WhatsApp at the same time.

## Confirm in 2 minutes

1. `curl -sS -o /dev/null -w '%{http_code}' https://nammeshub.com.ng` and again on `/api/health`.
2. Vercel dashboard → Deployments: is the current deployment Ready? Any failed build or rollback in progress?
3. Vercel → Logs (Functions): runtime errors in the last 15 minutes.
4. Sentry: is the error current and correlated with the deploy time?
5. Supabase status page / dashboard: project paused, over quota, or DB unreachable?

## Mitigate

- **Bad deploy:** Vercel → Deployments → the last known-good deployment → **Promote to Production**
  (or `vercel rollback <deployment-url>`). This is atomic and takes seconds.
- **Supabase paused/over quota:** restore the project in the Supabase dashboard; if the free-tier quota is
  the cause, stop non-essential traffic (turn off `uploads`, heavy pages) and contact Supabase support.
- **DNS/TLS:** check the Vercel domain settings and the registrar; do not change nameservers under pressure.
- **Never** edit an applied migration to fix an outage. Write a forward-fix migration.

## Comms

Post the pre-written banner and the WhatsApp copy: "The NAMMES Hub is temporarily unavailable. We are
working on it and will confirm when it is back. Your saved work is not lost." Update both when resolved.

## Escalate

Owner phone first. Supabase support only for database corruption or a paused project. Vercel status page
for platform-wide incidents.

## After

Postmortem within 72 hours using `docs/postmortems/TEMPLATE.md`; link it from the incident issue.
