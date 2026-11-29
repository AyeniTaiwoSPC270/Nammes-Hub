-- Stop the queue carrying HOD setup. Restoring the check constraint is the switch: with `hod_sport`,
-- `hod_team` and `hod_player` no longer accepted, `submit_change_request` cannot store one, so the three
-- branches left in `apply_change_request` are unreachable.
--
-- The function body is not restored here on purpose: re-declaring 200 lines to delete dead branches loses
-- more than it gains, and the branches only read columns that still exist. Re-applying
-- 20261129270000_hod_review_queue.sql drops this constraint first, so the pair stays in step.

alter table public.change_requests
  drop constraint if exists change_requests_entity_type_check;

alter table public.change_requests
  add constraint change_requests_entity_type_check
  check (entity_type in ('news', 'events', 'award_season', 'academic_calendar'));

delete from public.change_requests
  where entity_type in ('hod_sport', 'hod_team', 'hod_player')
    and status = 'pending';
