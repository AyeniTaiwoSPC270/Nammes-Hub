drop function if exists public.set_own_onboarding_step();
alter table public.profiles drop column if exists onboarding_step;
