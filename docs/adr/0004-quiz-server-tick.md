# 0004 — Live quiz time is owned by the server

**Status:** accepted · **Date:** 2026-11-09

## Context

A browser tab cannot be trusted to advance a shared game: it can close, sleep or disagree with every other
screen. The repo therefore puts the clock on `quiz_sessions.autopilot` and makes `api/_lib/quizSchedule.js:
dueStep` the only decision about what is due. Three callers apply that decision, all with the same
compare-and-swap: `api/quiz?action=tick` (pg_cron, every 5 seconds while an autopilot game is unfinished),
every `quiz-state` poll, and the host screen's `clock` op. A double fire is a 0-row update, never a skipped
question.

## Decision

The server advances the game. Browsers and the projector may request a step but never decide one. Every
transition goes through `dueStep` and the compare-and-swap, and every writer of `quiz_sessions.state` must
also write `state_changed_at` so the tick reads a fresh clock.

## Consequences

- A room keeps time even when every phone has closed; the five-second schedule bounds transition latency.
- The same rule serves hosted games, practice and battles without a second clock.
- Bracket mode is excluded from `dueStep` because settling a round is a side effect, not a pure decision.
- Any new writer of session state must be found by grepping update sites, not only autopilot handlers — a
  writer that bypasses the step update makes the tick step early.
