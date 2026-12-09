-- Indexes for the 35 foreign keys that had none.
--
-- Postgres indexes primary keys and unique constraints, but never a foreign key: every delete of a parent row scans the
-- child table to check for references, and every join on the key scans it too. On a small table this is invisible; on
-- `quiz_sessions` or `merch_orders` it is the difference between a delete taking a millisecond and taking a second.
--
-- The list comes from `scripts/sql/audit-fk-indexes.sql` run against staging on 2026-12-09; the audit output is kept in
-- `docs/db/fk-index-audit-2026-11.md`. Plain `create index` (not `concurrently`) because migrations run inside a
-- transaction, and `if not exists` so a database that already carries a few of these is not an error.
--
-- Nothing here is a unique constraint: these are lookups, not rules.

create index if not exists admin_announcements_created_by_idx on public.admin_announcements (created_by);
create index if not exists broadcast_drafts_created_by_idx on public.broadcast_drafts (created_by);
create index if not exists cbt_attempts_quiz_id_idx on public.cbt_attempts (quiz_id);
create index if not exists contact_messages_handled_by_idx on public.contact_messages (handled_by);
create index if not exists content_settings_events_look_id_idx on public.content_settings (events_look_id);
create index if not exists content_settings_news_look_id_idx on public.content_settings (news_look_id);
create index if not exists email_styles_created_by_idx on public.email_styles (created_by);
create index if not exists handbook_chapters_updated_by_idx on public.handbook_chapters (updated_by);
create index if not exists hod_awards_player_id_idx on public.hod_awards (player_id);
create index if not exists hod_awards_sport_id_idx on public.hod_awards (sport_id);
create index if not exists hod_awards_team_id_idx on public.hod_awards (team_id);
create index if not exists hod_board_seats_player_id_idx on public.hod_board_seats (player_id);
create index if not exists hod_comments_user_id_idx on public.hod_comments (user_id);
create index if not exists hod_match_events_player_id_idx on public.hod_match_events (player_id);
create index if not exists hod_match_events_team_id_idx on public.hod_match_events (team_id);
create index if not exists hod_matches_away_team_id_idx on public.hod_matches (away_team_id);
create index if not exists hod_matches_home_team_id_idx on public.hod_matches (home_team_id);
create index if not exists hod_matches_updated_by_idx on public.hod_matches (updated_by);
create index if not exists hod_potm_nominees_player_id_idx on public.hod_potm_nominees (player_id);
create index if not exists hod_potm_votes_nominee_id_idx on public.hod_potm_votes (nominee_id);
create index if not exists hod_predictions_first_scorer_id_idx on public.hod_predictions (first_scorer_id);
create index if not exists hod_teams_signup_jersey_question_idx on public.hod_teams (signup_jersey_question);
create index if not exists hod_teams_signup_name_question_idx on public.hod_teams (signup_name_question);
create index if not exists hod_teams_signup_role_question_idx on public.hod_teams (signup_role_question);
create index if not exists holiday_settings_active_theme_id_idx on public.holiday_settings (active_theme_id);
create index if not exists hub_feedback_handled_by_idx on public.hub_feedback (handled_by);
create index if not exists hub_feedback_user_id_idx on public.hub_feedback (user_id);
create index if not exists merch_orders_collected_by_idx on public.merch_orders (collected_by);
create index if not exists merch_orders_paid_by_idx on public.merch_orders (paid_by);
create index if not exists quiz_bracket_matches_player_a_idx on public.quiz_bracket_matches (player_a);
create index if not exists quiz_bracket_matches_player_b_idx on public.quiz_bracket_matches (player_b);
create index if not exists quiz_host_log_session_id_idx on public.quiz_host_log (session_id);
create index if not exists quiz_sessions_bracket_champion_idx on public.quiz_sessions (bracket_champion);
create index if not exists quiz_sessions_quiz_id_idx on public.quiz_sessions (quiz_id);
create index if not exists quizzes_created_by_idx on public.quizzes (created_by);
