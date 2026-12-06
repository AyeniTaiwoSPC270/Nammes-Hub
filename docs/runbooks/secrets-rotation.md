# Secrets rotation

Rotate every 90 days, and immediately if a key appears in a log, a screenshot, a commit or a chat.

| Secret | Where it is set | What it protects |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel → Project → Environment Variables (Production + Preview) | Bypasses RLS; the most powerful key in the system. Only `api/_lib/supabaseAdmin.js` may read it. |
| `TURNSTILE_SECRET` | Vercel (server) + `VITE_TURNSTILE_SITE_KEY` in the build env | Public form bot check. Site key may be public; the secret may not. |
| `RESEND_API_KEY` | Vercel | All transactional email. |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Vercel | Shared rate limiting (not yet wired; keep the pair together). |
| `WEBHOOK_SECRET` | Vercel | Signed calls from `pg_cron` to the action handlers. |

## Order (never revoke first)

1. Create the new value in the provider's dashboard (Supabase / Cloudflare / Resend / Upstash).
2. Set it in Vercel for **Production** (and Preview if used).
3. Redeploy, or wait for the env change to roll out.
4. Verify: `/api/health`, one contact submission, one email send, one signed cron action.
5. Revoke the old value at the provider.
6. Record the rotation date in ADMIN.md's table.

## Rollback

If the new value fails verification, put the old value back in Vercel and redeploy **before** revoking it
at the provider. Step 5 is the point of no return.

## Who may hold a value

The owner only. Do not paste a key into a PR, a ticket, a screenshot or a group chat. A shared password
manager entry with the owner as the only holder is the supported path.

## If a key leaks

Rotate immediately in the order above, then check `audit_log` and provider dashboards for use since the
leak. If `SUPABASE_SERVICE_ROLE_KEY` leaked, treat the database as compromised until reviewed.
