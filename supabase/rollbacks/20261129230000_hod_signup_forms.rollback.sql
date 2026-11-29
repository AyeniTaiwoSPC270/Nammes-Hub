-- Stop filling squads from forms. Players already created stay: they are real roster rows that an admin may
-- have edited, and deleting them would be a data loss rather than a rollback.

drop trigger if exists form_responses_hod_signup on public.form_responses;
drop function if exists public.hod_register_signup();

alter table public.hod_teams
  drop column if exists signup_jersey_question,
  drop column if exists signup_role_question,
  drop column if exists signup_name_question,
  drop column if exists signup_form_id;
