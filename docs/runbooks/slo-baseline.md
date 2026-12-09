# SLO baseline

The two targets, and the numbers actually measured against them. A target nobody measures is a wish; a measurement
nobody writes down cannot show a regression.

| SLO | Target | Source | Reviewed by |
|---|---|---|---|
| Availability | 99.5% of 5-minute probes | UptimeRobot, `/api/health` | owner, first Monday monthly |
| Latency | p95 < 500 ms, API responses | Sentry performance | owner, first Monday monthly |

## How each is read

- **Availability**: UptimeRobot's 30-day percentage for the monitor. 99.5% allows roughly 3.6 hours of downtime a month,
  which at a 5-minute probe is about 43 failed checks — so one red hour is inside budget and two in a week is not.
- **Latency**: Sentry → Performance → the `/api/*` transaction group, p95. The health probe's own `latencyMs` is a
  single database read and is *not* the SLO; it is only there to tell you the API is alive.
- **Both exclude planned work.** A deploy, an applied migration or a deliberate kill-switch test is annotated in the
  table, not counted as a failure. Say so in the row rather than leaving a dip unexplained.

## Weekly measurements

Fill one row per week. A blank week is a missing measurement, not a good week — write "not read" if nobody looked.

| Week starting | Availability | p95 (API) | Sentry events | Upstash commands | Note |
|---|---|---|---|---|---|
| 2026-12-08 | not read — monitor not created yet | not read | | | `alert-test` handler landed; UptimeRobot monitor still to be created (Phase 0 A3) |

## Burn rules

- **Fast burn (page):** more than 5% of requests failing across two consecutive 5-minute probes. This is the only
  condition that justifies interrupting the owner outside working hours.
- **Slow burn (review):** a week that finishes under 99.5%, or a p95 that has doubled against the previous week.
  Handled on the first Monday, not at 2am.
- **Exam window:** during a CBT window, one failed probe is enough to investigate. The cost of a stalled exam is not
  symmetric with the cost of a false alarm.

## Known limits of the measurement

- A 5-minute probe cannot see a 40-second outage. Short blips show up in Sentry as errors, not here.
- The probe runs from UptimeRobot's regions, not from a Nigerian campus network, so it does not measure what a student
  on a congested network experiences.
- Sentry's free tier samples; a p95 from a sampled week is an estimate, not a census.
