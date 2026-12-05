drop trigger if exists feature_flags_audit on public.feature_flags;

-- Only the two rows this migration created; `broadcasts` predates it and must stay.
delete from public.feature_flags where key in ('cbt_enabled', 'battles_enabled');
