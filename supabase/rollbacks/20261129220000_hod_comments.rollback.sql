-- Comments leave with the table. Nothing else reads them, so dropping the reader first and the table second
-- is the whole rollback.

drop function if exists public.hod_match_comments(uuid);
drop trigger if exists hod_comments_audit_del on public.hod_comments;
drop table if exists public.hod_comments;
