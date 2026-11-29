-- Let the review queue carry HOD Games setups: a sport, a team and a player.
--
-- The HOD tables were created admin-write with the review queue deliberately bypassed, because a score
-- waiting for approval during a live match is a missing score. That reasoning covers a *result*, not a
-- sport's name, a squad's roster or a player's jersey. Those are content, and a non-owner admin proposing
-- them should queue like every other content edit.
--
-- Matches and placements stay direct: `hod_match` and the desk are a record, and this migration does not add
-- them. The three types below are the setup a competition is built from.
--
-- Body copied from 20261114100000_content_email_controls.sql, with the three branches added before the final
-- else. Each branch names its columns explicitly, so a payload cannot write `created_at`, `updated_at` or a
-- column this migration did not intend to expose.

alter table public.change_requests
  drop constraint if exists change_requests_entity_type_check;

alter table public.change_requests
  add constraint change_requests_entity_type_check
  check (entity_type in ('news', 'events', 'award_season', 'academic_calendar',
                         'hod_sport', 'hod_team', 'hod_player'));

create or replace function public.apply_change_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  req public.change_requests%rowtype;
  target_season_id uuid;
  existing_ids uuid[];
  keep_ids uuid[];
  cat jsonb;
begin
  if not public.admin_mfa_ok() then
    raise exception 'Two-factor verification required';
  end if;
  if not public.is_owner() then
    raise exception 'Only the owner can review changes.';
  end if;

  select * into req from public.change_requests where id = p_id and status = 'pending';
  if not found then
    raise exception 'No pending request with that id.';
  end if;

  if req.entity_type = 'news' then
    if req.action = 'insert' then
      insert into public.news (id, category, tone, date, title, body, author, badge_tone, badge_label,
                               image_url, image_width_pct, video_kind, video_url, video_preview, video_position, video_duration,
                               video_preview_seconds, video_loop, email_members)
      values (
        req.payload->>'id', req.payload->>'category', req.payload->>'tone', (req.payload->>'date')::date,
        req.payload->>'title', req.payload->>'body', req.payload->>'author',
        req.payload->>'badge_tone', req.payload->>'badge_label', req.payload->>'image_url',
        (req.payload->>'image_width_pct')::int,
        req.payload->>'video_kind', req.payload->>'video_url',
        req.payload->>'video_preview',
        req.payload->>'video_position',
        nullif(req.payload->>'video_duration', ''),
        nullif(req.payload->>'video_preview_seconds', '')::int,
        (req.payload->>'video_loop')::boolean,
        coalesce((req.payload->>'email_members')::boolean, true)
      );
    else
      update public.news set
        category = req.payload->>'category', tone = req.payload->>'tone', date = (req.payload->>'date')::date,
        title = req.payload->>'title', body = req.payload->>'body', author = req.payload->>'author',
        badge_tone = req.payload->>'badge_tone', badge_label = req.payload->>'badge_label',
        image_url = req.payload->>'image_url', image_width_pct = (req.payload->>'image_width_pct')::int,
        video_kind = case when req.payload ? 'video_kind' then req.payload->>'video_kind' else video_kind end,
        video_url = case when req.payload ? 'video_url' then req.payload->>'video_url' else video_url end,
        video_preview = case when req.payload ? 'video_preview' then req.payload->>'video_preview' else video_preview end,
        video_position = case when req.payload ? 'video_position' then req.payload->>'video_position' else video_position end,
        video_duration = case when req.payload ? 'video_duration' then nullif(req.payload->>'video_duration', '') else video_duration end,
        video_preview_seconds = case when req.payload ? 'video_preview_seconds'
          then nullif(req.payload->>'video_preview_seconds', '')::int else video_preview_seconds end,
        video_loop = case when req.payload ? 'video_loop'
          then (req.payload->>'video_loop')::boolean else video_loop end,
        email_members = case when req.payload ? 'email_members'
          then (req.payload->>'email_members')::boolean else email_members end
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'events' then
    if req.action = 'insert' then
      insert into public.events (id, title, date, tone, meta, description, image_url, email_members)
      values (
        req.payload->>'id', req.payload->>'title', req.payload->>'date', req.payload->>'tone',
        req.payload->>'meta', req.payload->>'description', req.payload->>'image_url',
        coalesce((req.payload->>'email_members')::boolean, true)
      );
    else
      update public.events set
        title = req.payload->>'title', date = (req.payload->>'date')::date, tone = req.payload->>'tone',
        meta = req.payload->>'meta', description = req.payload->>'description', image_url = req.payload->>'image_url',
        email_members = case when req.payload ? 'email_members'
          then (req.payload->>'email_members')::boolean else email_members end
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'academic_calendar' then
    if req.action = 'insert' then
      insert into public.academic_calendar (id, session, semester, title, kind, starts_at, ends_at, note, remind_days)
      values (
        req.payload->>'id', req.payload->>'session', (req.payload->>'semester')::int, req.payload->>'title',
        req.payload->>'kind', nullif(req.payload->>'starts_at', '')::date, nullif(req.payload->>'ends_at', '')::date,
        req.payload->>'note', nullif(req.payload->>'remind_days', '')::int
      );
    else
      update public.academic_calendar set
        session = req.payload->>'session', semester = (req.payload->>'semester')::int, title = req.payload->>'title',
        kind = req.payload->>'kind', starts_at = nullif(req.payload->>'starts_at', '')::date,
        ends_at = nullif(req.payload->>'ends_at', '')::date, note = req.payload->>'note',
        remind_days = nullif(req.payload->>'remind_days', '')::int
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'hod_sport' then
    if req.action = 'insert' then
      insert into public.hod_sports (id, edition_id, name, slug, icon, sort, format, preset,
                                     clock_periods, clock_minutes, prediction_kind, representatives, board_games)
      values (
        req.payload->>'id', req.payload->>'edition_id', req.payload->>'name', req.payload->>'slug',
        coalesce(req.payload->>'icon', 'trophy'), coalesce((req.payload->>'sort')::smallint, 0),
        coalesce(req.payload->'format', '{"kind":"group_knockout","qualifiers":4,"third_place":true}'::jsonb),
        coalesce(req.payload->>'preset', 'football'),
        coalesce((req.payload->>'clock_periods')::smallint, 0),
        coalesce((req.payload->>'clock_minutes')::smallint, 0),
        coalesce(req.payload->>'prediction_kind', 'score'),
        coalesce((req.payload->>'representatives')::smallint, 1),
        coalesce((req.payload->>'board_games')::boolean, false)
      );
    else
      update public.hod_sports set
        name = req.payload->>'name',
        slug = req.payload->>'slug',
        icon = case when req.payload ? 'icon' then coalesce(req.payload->>'icon', 'trophy') else icon end,
        sort = case when req.payload ? 'sort' then coalesce((req.payload->>'sort')::smallint, 0) else sort end,
        format = case when req.payload ? 'format' then req.payload->'format' else format end,
        preset = case when req.payload ? 'preset' then coalesce(req.payload->>'preset', 'football') else preset end,
        clock_periods = case when req.payload ? 'clock_periods'
          then coalesce((req.payload->>'clock_periods')::smallint, 0) else clock_periods end,
        clock_minutes = case when req.payload ? 'clock_minutes'
          then coalesce((req.payload->>'clock_minutes')::smallint, 0) else clock_minutes end,
        prediction_kind = case when req.payload ? 'prediction_kind'
          then coalesce(req.payload->>'prediction_kind', 'score') else prediction_kind end,
        representatives = case when req.payload ? 'representatives'
          then coalesce((req.payload->>'representatives')::smallint, 1) else representatives end,
        board_games = case when req.payload ? 'board_games'
          then coalesce((req.payload->>'board_games')::boolean, false) else board_games end
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'hod_team' then
    if req.action = 'insert' then
      insert into public.hod_teams (id, sport_id, level, name, entry,
                                    signup_form_id, signup_name_question, signup_role_question, signup_jersey_question)
      values (
        req.payload->>'id', req.payload->>'sport_id', (req.payload->>'level')::smallint,
        nullif(req.payload->>'name', ''),
        case when req.payload->>'entry' = 'knockout' then 'knockout' else 'group' end,
        nullif(req.payload->>'signup_form_id', '')::uuid,
        nullif(req.payload->>'signup_name_question', '')::uuid,
        nullif(req.payload->>'signup_role_question', '')::uuid,
        nullif(req.payload->>'signup_jersey_question', '')::uuid
      );
    else
      update public.hod_teams set
        name = nullif(req.payload->>'name', ''),
        entry = case when req.payload ? 'entry'
          then case when req.payload->>'entry' = 'knockout' then 'knockout' else 'group' end
          else entry end,
        signup_form_id = case when req.payload ? 'signup_form_id'
          then nullif(req.payload->>'signup_form_id', '')::uuid else signup_form_id end,
        signup_name_question = case when req.payload ? 'signup_name_question'
          then nullif(req.payload->>'signup_name_question', '')::uuid else signup_name_question end,
        signup_role_question = case when req.payload ? 'signup_role_question'
          then nullif(req.payload->>'signup_role_question', '')::uuid else signup_role_question end,
        signup_jersey_question = case when req.payload ? 'signup_jersey_question'
          then nullif(req.payload->>'signup_jersey_question', '')::uuid else signup_jersey_question end
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'hod_player' then
    if req.action = 'insert' then
      insert into public.hod_players (id, team_id, full_name, jersey_no, role, is_captain)
      values (
        req.payload->>'id', req.payload->>'team_id',
        left(btrim(req.payload->>'full_name'), 80),
        nullif(req.payload->>'jersey_no', '')::smallint,
        nullif(left(btrim(coalesce(req.payload->>'role', '')), 40), ''),
        coalesce((req.payload->>'is_captain')::boolean, false)
      );
    else
      update public.hod_players set
        full_name = left(btrim(req.payload->>'full_name'), 80),
        jersey_no = case when req.payload ? 'jersey_no'
          then nullif(req.payload->>'jersey_no', '')::smallint else jersey_no end,
        role = case when req.payload ? 'role'
          then nullif(left(btrim(coalesce(req.payload->>'role', '')), 40), '') else role end,
        is_captain = case when req.payload ? 'is_captain'
          then coalesce((req.payload->>'is_captain')::boolean, false) else is_captain end
      where id = req.record_id;
    end if;

  elsif req.entity_type = 'award_season' then
    if req.action = 'insert' then
      insert into public.award_seasons (title, phase, created_by)
      values (req.payload->>'title', 'nominating', req.submitted_by)
      returning id into target_season_id;
    else
      target_season_id := req.record_id::uuid;
      update public.award_seasons set title = req.payload->>'title' where id = target_season_id;
    end if;

    select coalesce(array_agg(id), array[]::uuid[]) into existing_ids
      from public.award_categories where season_id = target_season_id;
    select coalesce(array_agg((c->>'id')::uuid), array[]::uuid[]) into keep_ids
      from jsonb_array_elements(req.payload->'categories') c;

    delete from public.award_categories
      where season_id = target_season_id and not (id = any(keep_ids));

    for cat in select * from jsonb_array_elements(req.payload->'categories')
    loop
      if (cat->>'id')::uuid = any(existing_ids) then
        update public.award_categories
          set title = cat->>'title', description = cat->>'description', sort_order = (cat->>'sort_order')::int
        where id = (cat->>'id')::uuid;
      else
        insert into public.award_categories (id, season_id, title, description, sort_order)
        values ((cat->>'id')::uuid, target_season_id, cat->>'title', cat->>'description', (cat->>'sort_order')::int);
      end if;
    end loop;

  else
    raise exception 'Unknown entity type: %', req.entity_type;
  end if;

  update public.change_requests
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_id;
end;
$$;
