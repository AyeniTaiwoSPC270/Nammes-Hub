-- HOD Games: comments on a fixture, written by signed-in students.
--
-- Anonymous comments were rejected: the vote and the prediction card use a hashed device token because they
-- are one tap, but speech needs an author the organiser can act on. The site already has student accounts
-- and `profiles`, so a comment belongs to `auth.uid()` and is moderated from the Fans tab.
--
-- The author's name is not copied into the row. `hod_match_comments` is a security-definer reader that
-- joins `profiles`, because `profiles` is own-row-only under RLS: a comment joined from the browser would
-- either be refused or force a second policy that exposes every profile. One function keeps the name live
-- when a student corrects it.

create table public.hod_comments (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.hod_matches (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index hod_comments_match_idx on public.hod_comments (match_id, created_at desc);

comment on table public.hod_comments is
  'Match comments. Authored by a signed-in student; hidden rows stay in the table so moderation is reversible.';

alter table public.hod_comments enable row level security;

-- A hidden comment is invisible to everyone but its author and an admin: a student must still be able to
-- see what they wrote, and an admin needs the row to unhide it.
create policy hod_comments_public_select on public.hod_comments for select
  using (not hidden or auth.uid() = user_id or (select public.is_admin()));

create policy hod_comments_author_insert on public.hod_comments for insert
  with check (auth.uid() = user_id);

create policy hod_comments_author_delete on public.hod_comments for delete
  using (auth.uid() = user_id or (select public.is_admin()));

create policy hod_comments_admin_update on public.hod_comments for update
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.hod_comments from anon, authenticated;
grant select on public.hod_comments to anon;
grant select, insert, delete on public.hod_comments to authenticated;
-- `hidden` is the only column an update may touch, and only an admin may. The column grant says so; the
-- policy above repeats it, because a grant without a policy is an open door.
grant update (hidden) on public.hod_comments to authenticated;

create policy mfa_required_insert on public.hod_comments as restrictive for insert
  with check ((select public.admin_mfa_ok()) or auth.uid() = user_id);
create policy mfa_required_update on public.hod_comments as restrictive for update
  using ((select public.admin_mfa_ok()));
create policy mfa_required_delete on public.hod_comments as restrictive for delete
  using ((select public.admin_mfa_ok()) or auth.uid() = user_id);

create trigger hod_comments_audit_del after delete on public.hod_comments
  for each row execute function public.log_change();

-- ---------- Reads ----------
-- One comment's public shape, with the author's name resolved. `hidden` rows are returned only to their
-- author or an admin, so the page can show a student their own moderated comment.
create or replace function public.hod_match_comments(p_match uuid)
returns table (id uuid, body text, created_at timestamptz, hidden boolean, author_name text, mine boolean)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    c.body,
    c.created_at,
    c.hidden,
    coalesce(nullif(btrim(p.full_name), ''), 'Student') as author_name,
    auth.uid() = c.user_id as mine
  from public.hod_comments c
  left join public.profiles p on p.user_id = c.user_id
  where c.match_id = p_match
    and (not c.hidden or auth.uid() = c.user_id or (select public.is_admin()))
  order by c.created_at desc
$$;

revoke execute on function public.hod_match_comments(uuid) from public;
grant execute on function public.hod_match_comments(uuid) to anon, authenticated;
