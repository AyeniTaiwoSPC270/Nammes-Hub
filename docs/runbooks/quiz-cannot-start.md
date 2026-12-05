# Runbook — quiz cannot start or advance

**Severity:** SEV-2 (a live room is stuck while people watch).

## Symptoms

- The host screen stays on lobby after 4:00, or on a question after its timer.
- Phones poll but the state never changes.
- Players see "This game is full" or "This game is locked" unexpectedly.

## Confirm in 2 minutes

1. Host screen: does the state change when the host presses the manual control? If yes, the clock is the
   problem, not the room.
2. Supabase SQL editor (owner):
   ```sql
   select id, state, autopilot, paused_at, scheduled_at, lobby_start_at, state_changed_at
   from public.quiz_sessions where join_code = '<CODE>';
   ```
3. Is the tick scheduled and running?
   ```sql
   select jobid, jobname, schedule from cron.job where jobname = 'quiz-tick';
   select status, start_time, end_time from cron.job_run_details
   where jobid = (select jobid from cron.job where jobname = 'quiz-tick')
   order by start_time desc limit 5;
   ```
4. Is the lobby full but not started? Check `max_players`, player count and `full_at`.

## Mitigate

- **Tick missing or failing:** re-run the schedule from `20261113100000_quiz_tick_schedule.sql` on the
  database (it is idempotent for a job of the same name). Do not create a second job.
- **Stuck session:** the host can use the manual control; if it refuses, an owner may set the state in a
  transaction:
  ```sql
  begin;
  update public.quiz_sessions
  set state = 'question', state_changed_at = now(), paused_at = null
  where join_code = '<CODE>' and state = 'lobby';
  commit;
  ```
  Only the owner runs this, and only for a game that is not already advancing.
- **Paused room:** clear `paused_at` from the host screen; do not clear it in SQL unless the host is gone.
- **Over-full lobby:** raise `max_players` from the host screen; never delete players from the table while
  the game is running.
- If the room cannot be recovered in 10 minutes, start a fresh game with a new code and tell the room.

## Comms

Tell the room in one sentence and give them the new code if you restart.

## Escalate

Owner, then the quiz feature owner. Supabase support only if the database itself is unreachable.

## After

Postmortem if the game was abandoned. Add a regression test for the state path that stuck.
