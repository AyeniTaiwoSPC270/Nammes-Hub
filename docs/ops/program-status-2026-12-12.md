# Improvement Program — status by plan

**As of:** 2026-12-13 (first written 2026-12-12, updated after #300–#302). **Source:** the status block in
`docs/superpowers/plans/2026-11-09-program-build-order.md`, re-checked against the repo. That block predates the
feature-folder and e2e PRs, so its 6.2 and 6.4 entries are stale; this file is current.
**Scope:** all 35 implementation plans listed in the build order's seven phases.

Counts: **26 done · 6 partial · 1 not started · 2 closed = 35.**

---

## Fully done (26)

### Phase 1 — Repo safety and CI
| # | Plan | Evidence |
|---|---|---|
| 1.1 | `2026-11-09-dev-workflow-and-adr.md` | husky + commitlint + PR template + `docs/adr/` |
| 1.2 | `2026-11-09-security-ci.md` | CodeQL, Dependabot, `npm audit` gate in CI |

### Phase 2 — Staging
| # | Plan | Evidence |
|---|---|---|
| 2.1 | `2026-11-09-staging-environment.md` | 108 migrations applied to project `hsrlqubjycwmyfxchkwv`, 97 public tables, idempotent `npm run seed:staging`, `/api/health` green on the `staging` branch |

### Phase 3 — Security and integrity
| # | Plan | Evidence |
|---|---|---|
| 3.2 | `2026-11-09-input-validation-zod.md` | `zod` dependency, validation in `api/_lib/` |
| 3.3 | `2026-11-09-html-sanitization.md` | `docs/security/html-surfaces.md` |
| 3.4 | `2026-11-09-admin-audit-and-least-privilege.md` | `docs/security/admin-mutations-inventory.md`, `audit_log` writes |
| 3.5 | `2026-11-09-slo-and-alerting.md` | health contract, Telegram sender, `alert-test` action, `docs/runbooks/slo-baseline.md` |
| 3.6 | `2026-11-09-incident-response-and-runbooks.md` | `docs/runbooks/`, `feature_flags` + `src/data/featureFlags.js` + `src/components/FeatureGate.jsx` |
| 3.7 | `2026-11-09-database-migration-hygiene.md` | FK index audit, retention sweep, `page_views_daily` |

### Phase 4 — Performance and scale
| # | Plan | Evidence |
|---|---|---|
| 4.3 | `2026-11-09-bundle-and-chunking.md` | entry gzip 158.71 → 101.70 kB, budget enforced in CI (`docs/perf/bundle-baseline-2026-12.md`) |
| 4.5 | `2026-11-09-web-vitals-rum.md` | vitals reported as Sentry events keyed by route template (`docs/perf/web-vitals-2026-12.md`) |
| 4.6 | `2026-11-09-admin-analytics-rollup.md` | N+1 audit: 0 true positives; Phase B closed for lack of evidence (`docs/perf/nplus1-report-2026-12.md`) |

### Phase 5 — Usability and UX
| # | Plan | Notes |
|---|---|---|
| 5.1 | `2026-11-09-error-feedback-and-undo.md` | extends `EmptyState`; adoptions in `docs/perf/undo-adoptions.md` |
| 5.2 | `2026-11-09-accessibility-completion.md` | `docs/a11y/audit-2026-12.md` |
| 5.3 | `2026-11-09-ux-onboarding-and-guidance.md` | builds on 5.1 + 5.2 |
| 5.4 | `2026-11-09-pwa-offline.md` | service worker, shell precache, held-back update prompt |
| 5.5 | `2026-11-09-mobile-quiz-host.md` | host and battle phone layout; **rendered at 390 px and 320 px in Chrome, not on a physical handset** |
| 5.6 | `2026-11-09-content-search.md` | public ⌘K palette over five tables, anon-key reads, `search` rate-limit bucket |

### Phase 6 — Codebase structure
| # | Plan | Evidence |
|---|---|---|
| 6.1 | `2026-11-09-app-route-registry.md` | route table in `src/routes/` with a 113-entry baseline test (`docs/perf/routes-baseline-2026-12.md`) |
| 6.2 | `2026-11-09-feature-folder-migration.md` | quiz, cbt, awards, outlines, forms, calendar and admin all live in `src/features/<domain>` (PRs #276, #284–#288, #296, #297); the AGENTS.md layout table records the migration as complete |
| 6.4 | `2026-11-09-e2e-and-dead-code.md` | five-journey Playwright smoke suite and an `e2e` CI job (#298), mutation-checked; knip report, cleanup and quarterly check (#299, `docs/perf/knip-report-2026-12.md`). Two journeys differ from the plan because CI is hermetic: home asserts the app shell (the hero is database content) and CGPA proves the sign-in gate (the calculator needs a signed-in user) |
| 6.5 | `2026-11-09-design-system-governance.md` | token tests, drift script, `docs/design/components.md`, `docs/design/DEPRECATED.md` |

### Phase 7 — Privacy, discoverability, cost
| # | Plan | Notes |
|---|---|---|
| 7.1 | `2026-11-09-privacy-first-analytics.md` | seven-event funnel, North Star card, variant assignment — **migration not applied** |
| 7.2 | `2026-11-09-data-governance-ndpr.md` | privacy page + `docs/privacy/inventory.md`; **export endpoint and retention enforcement deliberately deferred** |
| 7.3 | `2026-11-09-seo-structured-data.md` | `robots.txt`, `scripts/generate-sitemap.mjs` in `npm run build`, per-page meta/JSON-LD |
| 7.4 | `2026-11-09-cost-guardrails.md` | `EMAIL_MONTHLY_CAP` in `api/_lib/emailQuota.js`, `docs/ops/cost-inventory.md` |

---

## Partly done (6)

| # | Plan | Landed | Still missing |
|---|---|---|---|
| 2.2 | `2026-11-09-backup-and-restore-drill.md` | workflow, encryption, one rehearsed drill | Production dump fails on the `auth` grant, so **no nightly release exists** |
| 3.1 | `2026-11-09-rate-limiting.md` | module, public handlers, quiz-join, burst-drill script | **Drill never run against a deployment** |
| 4.1 | `2026-11-09-cache-and-pooling.md` | cache module, quiz-open key | Pooler and three of four cache keys closed as not applicable (`docs/perf/cache-and-pooling-2026-12.md`) |
| 4.2 | `2026-11-09-api-payload-and-pagination.md` | `select('*')` ratchet at 146; the 2026-12-13 follow-up in `docs/perf/payload-audit-2026-12.md` | Narrowing deliberately not done: every column on the public list tables has a reader, and the wide ones need a list/detail split. **Recommended: close at the ratchet** (owner decision pending); reopen only on production size evidence |
| 4.4 | `2026-11-09-asset-delivery.md` | `public/` size gate | **Handbook PDF move blocked on the Storage bucket** |
| 7.5 | `2026-11-09-admin-handbook-and-handover.md` | `ADMIN.md` "Start here" half (roles table from the code's real guards, 25 tasks, emergency, glossary), `docs/admin/handover.md`, a first-time card on `/admin` (#301) | **Not verified by a person.** The click-paths were written from the code and have not been followed on staging with a real admin account, so there is no "last verified" date. The owner must approve the card copy and fill in the contact table. No cheat sheet, screenshots or admin tour video |

---

## Not started (1)

| # | Plan | State |
|---|---|---|
| 4.7 | `2026-11-09-load-testing-live-quiz.md` | `scripts/quiz-load-drill.mjs` and `npm run quiz:load` are written and tested (12 tests), but the ladder has **never been run against a deployment**, so no numbers are recorded |

---

## Closed (2)

| # | Plan | Decision |
|---|---|---|
| 1.3 | `2026-11-09-repo-hygiene.md` | **Declined** by the owner on 2026-12-09 — no force-push. The ruleset half is in place; the `video/` blobs stay in git history, so clones stay large and a future size limit would be handled by a fresh repository, not a rewrite |
| 6.3 | `2026-11-09-typescript-core-migration.md` | **Paused** — contradicts the repo's plain-JSX rule (`AGENTS.md`) |

---

## Outstanding gates (not plans, but they block "definition of done")

- Staging browser walk-through: signup → CBT → quiz → outlines, end to end.
- The admin walk-through that gives `ADMIN.md` its "last verified" date (step 1 of `docs/admin/handover.md`), the owner's approval of the first-time card copy, and the filled-in contact table (7.5).
- The `auth` grant plus one green nightly production dump (2.2).
- UptimeRobot pointed at `/api/health` (3.5, Phase 0 setup).
- `VERCEL_AUTOMATION_BYPASS_SECRET` provisioned (the staging keepalive works without it).
- `2026-11-09-program-post-deploy-verification.md` executed on production and signed off by the owner.

## Definition of done for the program

From `2026-11-09-program-build-order.md`:

1. All 35 plans executed; `npm run lint && npm test && npm run build` green on master.
2. The post-deploy verification checklist fully executed on production and signed off.
3. One clean restore drill and one CBT exam-week rehearsal on staging.
4. `ADMIN.md` is the single operational source of truth; `AGENTS.md` reflects the new structure.

With 26 done and 6 partial, the remaining work is: 4.7 start to finish, plus the named remainder on 2.2, 3.1,
4.4 and 7.5, and a decision on 4.2 (close at the ratchet, or reopen on evidence). 4.1's remainder is as stated in its row.
4.7 and 3.1 need a deployment to run against, and
both write real data; 2.2 and 4.4 need the owner (the `auth` grant, the Storage bucket); 7.5 needs a person to walk it.
