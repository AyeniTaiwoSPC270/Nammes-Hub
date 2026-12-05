# Runbook — database locked or saturated

**Severity:** SEV-1 if writes fail; SEV-2 if only some queries are slow.

## Symptoms

- Requests hang, then return 500/504; Sentry shows statement timeouts.
- Writes fail with "could not obtain lock" or connection-pool exhaustion.
- A migration or backfill appears to hold a lock.

## Confirm in 2 minutes

1. Supabase dashboard → Database → active connections and CPU. Is the connection count at the pooler limit?
2. Owner SQL:
   ```sql
   select pid, state, wait_event_type, wait_event, now() - query_start as age,
          left(query, 120) as query
   from pg_stat_activity
   where datname = current_database() and state <> 'idle'
   order by age desc limit 20;
   ```
3. Look for `wait_event_type = 'Lock'` and find the blocking pid:
   ```sql
   select pg_blocking_pids(pid) from pg_stat_activity where wait_event_type = 'Lock';
   ```
4. Check whether a long transaction or a `for update` (merch booking, quiz advance) is stuck.

## Mitigate

- **Idle-in-transaction** older than a few minutes: `select pg_terminate_backend(<pid>);` — owner only,
  and only after confirming it is not a running migration.
- **Blocking DDL:** stop the deploy that started it; do not run a second migration on top.
- **Pool exhaustion:** reduce concurrency (pause a heavy job), confirm the app is using the pooled
  connection string, and let connections drain before restarting.
- **Never** restart the database to clear a lock unless the owner agrees and backups are recent.

## Comms

If writes are failing, post the degradation banner and say what still works (reads usually do).

## Escalate

Owner, then Supabase support for platform-level saturation or corruption.

## After

Postmortem for any lock that required terminating a backend. Record the query and add an index or a
shorter transaction if that is the cause.
