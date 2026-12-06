# 0003 — AAL2 (MFA) for admin mutations

**Status:** accepted · **Date:** 2026-11-09

## Context

An admin session is a password compromise away from full control of the Hub. Supabase reports the token's
assurance level (`aal`); `api/_lib/authz.js:getCaller()` verifies the JWT server-side, looks up the `admins`
row, and — when the `require_admin_mfa` feature flag is enabled — rejects an admin whose token is not
`aal2` with 403. The SQL side mirrors this: destructive admin functions call `admin_mfa_ok()` before acting.
Enforcement is off by default, so an existing admin is not locked out until the owner turns the flag on.

## Decision

Admin mutations require an AAL2 session whenever `require_admin_mfa` is enabled. Admin-only API routes go
through `getCaller`; security-definer functions that bypass RLS go through `admin_mfa_ok()`. A missing or
unreadable `aal` is treated as the lowest level, never as a pass.

## Consequences

- Turning the flag on protects every admin surface at once; turning it off is a documented rollback.
- Because the default is off, the protection is only real once the flag is enabled — the flag state is part
  of the security posture and must be checked, not assumed.
- A second factor is now a deployment concern: admins need it enrolled before enforcement is switched on.
- `service_role` calls have no user JWT, so destructive handlers pass the verified actor id explicitly rather
  than relying on `auth.uid()`.
