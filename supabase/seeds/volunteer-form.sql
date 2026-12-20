-- NAMMES Hub Volunteer Application: one form and its 17 questions on the existing forms feature (/forms).
--
-- Run once in the Supabase SQL editor. Safe to re-run: it stops if a form with this title already exists.
-- To start over:  delete from public.forms where title = 'NAMMES Hub Volunteer Application';
-- (form_questions and form_responses cascade, so this also deletes any applications received.)
--
-- Settings, from the decisions made:
--   open to anyone (require_signin = false), one response per person off, no edit after submit,
--   focus mode on (no navbar/footer while filling in), accepting responses.
--
-- closes_at: isFormOpen() treats the form as closed once now >= closes_at, so 8 Jan 00:00 Lagos time
-- (UTC+1, no daylight saving) keeps it open through the whole of 7 January 2027.
--
-- theme: forest-green gradient page (#0b2417 to #1c6b3a), white cards with green titles and questions, and
-- the site's orange (orange-500, #ff5a1f) as the accent for the buttons, progress bar and links. Only the
-- changed keys are stored; normalizeTheme fills in the rest.
--
-- Already ran an earlier version of this file? Update the look in place instead of re-creating the form:
--   update public.forms set theme = '<the theme JSON below>'::jsonb
--   where title = 'NAMMES Hub Volunteer Application';

do $$
declare
  v_owner uuid;
  v_form uuid;
  v_levels text[] := array['100','200','300','400','500'];
  v_roles jsonb := '["Publicity","Events","News","Scholarships and Opportunities","Resources (100 level)","Resources (200 level)","Resources (300 level)","Resources (400 level)","Resources (500 level)"]';
begin
  select id into v_owner from auth.users where email = '240406009@live.unilag.edu.ng';
  if v_owner is null then
    raise exception 'No auth user with that email. Sign in to the Hub once with it, or edit the email above.';
  end if;

  if exists (select 1 from public.forms where title = 'NAMMES Hub Volunteer Application') then
    raise exception 'The volunteer form already exists. Delete it first (see the top of this file) to recreate it.';
  end if;

  insert into public.forms
    (title, description, created_by, is_accepting_responses, closes_at,
     require_signin, one_response_per_person, allow_edit_after_submit, focus_mode, theme)
  values (
    'NAMMES Hub Volunteer Application',
    'Apply to join the Hub team. Applications close on 7 January. Every volunteer gets a certificate at the end.',
    v_owner, true, '2027-01-08 00:00:00+01',
    false, false, false, true,
    '{
      "preset": "nammes",
      "accent": "#ff5a1f",
      "page": { "type": "gradient", "color": "#0b2417", "color2": "#1c6b3a", "angle": 160 },
      "card": { "color": "#ffffff", "opacity": 100, "radius": 8, "border": true, "shadow": "sm" },
      "text": { "color": "#1c1b1b", "muted": "#424843" },
      "title": { "color": "#0b2417", "bold": true },
      "question": { "color": "#0b2417" },
      "width": "medium",
      "showProgress": true
    }'::jsonb
  )
  returning id into v_form;

  insert into public.form_questions (form_id, position, type, label, required, options)
  values
    (v_form,  1, 'short_text',      'Full name', true, null),
    (v_form,  2, 'dropdown',        'Level', true, to_jsonb(v_levels)),
    (v_form,  3, 'short_text',      'Matric number', true, null),
    (v_form,  4, 'multiple_choice', 'Are you a current NAMMES member?', true, '["Yes","No"]'),
    (v_form,  5, 'short_text',      'Email address', true, null),
    (v_form,  6, 'short_text',      'WhatsApp number', true, null),
    (v_form,  7, 'dropdown',        'First choice role', true, v_roles),
    (v_form,  8, 'dropdown',        'Second choice role', false, v_roles || '["No second choice"]'::jsonb),
    (v_form,  9, 'paragraph',       'Why do you want to join the Hub team?', true, null),
    (v_form, 10, 'dropdown',        'How many hours a week can you give?', true, '["1 to 2","3 to 5","6 to 10","More than 10"]'),
    (v_form, 11, 'short_text',      'Publicity only: links to your social media pages (Instagram, X, TikTok)', false, null),
    (v_form, 12, 'checkboxes',      'Publicity only: which of these can you do?', false,
       '["Graphic design","Video editing","Photography","Writing captions","Running a social media page"]'),
    (v_form, 13, 'file_upload',     'Publicity only: a sample of your work', false, null),
    (v_form, 14, 'checkboxes',      'Resources only: what do you have access to?', false,
       '["Past questions","Lecture notes","Slides or textbooks","Nothing yet but I can collect"]'),
    (v_form, 15, 'checkboxes',      'Resources only: which of these do you have?', false,
       '["Smartphone","Laptop","Scanner or a good phone camera","Reliable internet"]'),
    (v_form, 16, 'multiple_choice', 'Events, News and Scholarships roles only: do you have a phone or laptop and internet to post updates regularly?', false,
       '["Yes","No"]'),
    (v_form, 17, 'checkboxes',      'I understand that posting access is given only after approval and can be removed', true,
       '["I understand"]');

  raise notice 'Created volunteer form %', v_form;
end $$;
