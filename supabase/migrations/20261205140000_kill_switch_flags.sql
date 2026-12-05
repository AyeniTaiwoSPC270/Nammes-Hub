-- Kill switches for the two highest-stakes surfaces. `broadcasts` already exists (20260929121000) and is
-- reused for the broadcast compose screen; adding a second broadcasts key would make one switch do nothing.
-- Rows are only inserted when absent, so a flag the owner has already flipped is not reset by a redeploy.
insert into public.feature_flags (key, enabled) values
  ('cbt_enabled', true),
  ('battles_enabled', true)
on conflict (key) do nothing;

-- Feature-flag flips happen in the browser through the owner's update policy, not through a handler, so the
-- ledger is kept by a trigger. log_change already exists (20260929120000_audit_log.sql) and runs as definer.
create trigger feature_flags_audit after update on public.feature_flags
  for each row execute function public.log_change();
