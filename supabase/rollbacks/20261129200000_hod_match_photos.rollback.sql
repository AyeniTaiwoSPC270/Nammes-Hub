-- Back to a single album link. Dropping the table is the rollback: the files in the events bucket are
-- left alone, because a storage delete here would be a second, unreviewed destructive action.

drop trigger if exists hod_match_photos_audit_del on public.hod_match_photos;
drop table if exists public.hod_match_photos;
