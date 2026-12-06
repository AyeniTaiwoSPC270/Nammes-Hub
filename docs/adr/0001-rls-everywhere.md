# 0001 — Row Level Security on every table

**Status:** accepted · **Date:** 2026-11-09

## Context

The browser talks to Supabase directly with the public anon key, so any table without RLS is world-readable
or world-writable. Every table created by `supabase/migrations` (67 at the time of writing, plus 27 in
`supabase/history`) is followed by `alter table … enable row level security`; an automated scan finds no
table without it. Access rules live in policies that use `auth.uid()`, `public.is_admin()` and owner checks,
and the admin-only mutations are additionally gated at the function and API layer (`api/_lib/authz.js`).

## Decision

RLS is mandatory on every table in `public`. A table is not considered finished until it has RLS enabled and
policies that describe who may select, insert, update and delete. Security-definer functions are the only
sanctioned way to bypass a policy, and each one re-checks the caller.

## Consequences

- The anon key can ship in the client bundle without granting more than the policies allow.
- A new table with no policy fails closed: it returns nothing rather than everything.
- Every new table needs its policies reviewed in the same migration; a table that is added without them is a
  defect, not a follow-up.
- `service_role` bypasses RLS by design, so handlers using the service key must do their own authorisation
  (`getCaller`, `admin_mfa_ok()`), not rely on the table policy.
