-- HOD Games: a level's squad can fill itself from a form.
--
-- Registering a team was a second copy of data the department already collects: a form asks for a name, a
-- role and a jersey number, and the organiser retyped the answers onto the Squads tab. A team may now name
-- a signup form and the three questions that carry the name, the role and the number; a submitted response
-- becomes a `hod_players` row.
--
-- Why three question columns rather than "the first question is the name": a form is authored freely and
-- the admin must be able to point at the right box. A question left unmapped simply stores nothing.
--
-- A trigger, not an endpoint, so every path that writes a response fills the squad: the public submission
-- endpoint, a signed-in student's submission and an admin's manual insert. The function is SECURITY DEFINER
-- because `hod_players` only grants writes to an admin and a student submitting a form is not one.
--
-- Duplicates are skipped by name rather than blocked by a unique index: existing squads may already hold two
-- players with the same name, and a migration that fails on production data is worse than a guard.

alter table public.hod_teams
  add column signup_form_id uuid references public.forms (id) on delete set null,
  add column signup_name_question uuid references public.form_questions (id) on delete set null,
  add column signup_role_question uuid references public.form_questions (id) on delete set null,
  add column signup_jersey_question uuid references public.form_questions (id) on delete set null;

comment on column public.hod_teams.signup_form_id is
  'A form whose responses register players into this team. Null means the squad is entered by hand.';
comment on column public.hod_teams.signup_name_question is
  'The question whose answer is the player''s name. Required for the bridge to run at all.';

create index hod_teams_signup_form_idx on public.hod_teams (signup_form_id)
  where signup_form_id is not null;

create or replace function public.hod_register_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  team record;
  player_name text;
  player_role text;
  player_jersey smallint;
begin
  for team in
    select id, signup_name_question, signup_role_question, signup_jersey_question
    from public.hod_teams
    where signup_form_id = new.form_id
      and signup_name_question is not null
  loop
    player_name := btrim(coalesce(new.answers ->> team.signup_name_question::text, ''));
    continue when player_name = '';

    player_role := nullif(left(btrim(coalesce(new.answers ->> team.signup_role_question::text, '')), 40), '');

    -- A jersey box is free text on a form. A number outside 1–99, or a word, becomes null rather than
    -- failing the submission: the response is still worth keeping.
    player_jersey := null;
    begin
      player_jersey := nullif(btrim(coalesce(new.answers ->> team.signup_jersey_question::text, '')), '')::smallint;
    exception when others then
      player_jersey := null;
    end;
    if player_jersey is null or player_jersey < 1 or player_jersey > 99 then
      player_jersey := null;
    end if;

    if not exists (
      select 1 from public.hod_players p
      where p.team_id = team.id
        and lower(btrim(p.full_name)) = lower(player_name)
    ) then
      insert into public.hod_players (team_id, full_name, role, jersey_no)
      values (team.id, left(player_name, 80), player_role, player_jersey);
    end if;
  end loop;
  return new;
end $$;

comment on function public.hod_register_signup() is
  'Turns a form response into squad rows for every team whose signup_form_id names that form.';

create trigger form_responses_hod_signup after insert on public.form_responses
  for each row execute function public.hod_register_signup();
