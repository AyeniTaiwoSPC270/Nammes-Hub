-- HOD Games: the Awards page.
--
-- Most awards are computed, not stored: the champion comes from the bracket, the golden boot from match
-- events, the fan favourite from POTM votes. The one thing no score can produce is a curated award —
-- MVP, best dressed, most disciplined — so only those live here. Keeping the computed awards out of the
-- table means an award cannot go stale while its underlying result changes.

create table public.hod_awards (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.hod_editions (id) on delete cascade,
  -- Null is an edition-wide award ("Sportsmanship", "Best Dressed"); set is a sport's own award.
  sport_id uuid references public.hod_sports (id) on delete set null,
  -- All three attribution columns are nullable: an award can name a player, a winning level, or just text
  -- ("The 300L supporters"). Deleting a player must not delete the award that mentions them.
  player_id uuid references public.hod_players (id) on delete set null,
  team_id uuid references public.hod_teams (id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  awardee text check (awardee is null or char_length(awardee) between 1 and 80),
  citation text check (citation is null or char_length(citation) <= 300),
  photo_url text check (photo_url is null or photo_url ~ '^https://'),
  sort smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An award with no name at all is a blank card on the page.
  constraint hod_awards_identified check (
    player_id is not null or team_id is not null or awardee is not null
  )
);

create index hod_awards_edition_idx on public.hod_awards (edition_id, sort);

create trigger hod_awards_touch before update on public.hod_awards
  for each row execute function public.touch_hod_updated_at();

alter table public.hod_awards enable row level security;

create policy hod_awards_public_select on public.hod_awards for select using (true);
create policy hod_awards_admin_insert on public.hod_awards for insert with check ((select public.is_admin()));
create policy hod_awards_admin_update on public.hod_awards for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy hod_awards_admin_delete on public.hod_awards for delete using ((select public.is_admin()));

revoke all on public.hod_awards from anon, authenticated;
grant select on public.hod_awards to anon;
grant select, insert, update, delete on public.hod_awards to authenticated;

-- Additive and restrictive, same as every other admin-writable HOD table.
create policy mfa_required_insert on public.hod_awards as restrictive for insert with check ((select public.admin_mfa_ok()));
create policy mfa_required_update on public.hod_awards as restrictive for update using ((select public.admin_mfa_ok())) with check ((select public.admin_mfa_ok()));
create policy mfa_required_delete on public.hod_awards as restrictive for delete using ((select public.admin_mfa_ok()));

create trigger hod_awards_audit_del after delete on public.hod_awards
  for each row execute function public.log_change();
