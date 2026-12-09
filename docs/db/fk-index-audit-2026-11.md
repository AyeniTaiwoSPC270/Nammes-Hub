# Foreign-key index audit — staging, 2026-12-09

Produced by `scripts/sql/audit-fk-indexes.sql` against the staging project (`hsrlqubjycwmyfxchkwv`), not production:
`pg_stat_user_indexes` on an untouched database reports every index as unused, so the counters here are only a
list of what exists, never a recommendation.

**35 foreign keys had no covering index.** They are fixed by
`supabase/migrations/20261110090000_fk_index_coverage.sql`, which adds one index per row below; the rollback drops
exactly those names. Re-running the first query after applying it returns zero rows.

| Table | FK column |
|---|---|
| `admin_announcements` | `created_by` |
| `broadcast_drafts` | `created_by` |
| `cbt_attempts` | `quiz_id` |
| `contact_messages` | `handled_by` |
| `content_settings` | `events_look_id` |
| `content_settings` | `news_look_id` |
| `email_styles` | `created_by` |
| `handbook_chapters` | `updated_by` |
| `hod_awards` | `player_id` |
| `hod_awards` | `sport_id` |
| `hod_awards` | `team_id` |
| `hod_board_seats` | `player_id` |
| `hod_comments` | `user_id` |
| `hod_match_events` | `player_id` |
| `hod_match_events` | `team_id` |
| `hod_matches` | `away_team_id` |
| `hod_matches` | `home_team_id` |
| `hod_matches` | `updated_by` |
| `hod_potm_nominees` | `player_id` |
| `hod_potm_votes` | `nominee_id` |
| `hod_predictions` | `first_scorer_id` |
| `hod_teams` | `signup_jersey_question` |
| `hod_teams` | `signup_name_question` |
| `hod_teams` | `signup_role_question` |
| `holiday_settings` | `active_theme_id` |
| `hub_feedback` | `handled_by` |
| `hub_feedback` | `user_id` |
| `merch_orders` | `collected_by` |
| `merch_orders` | `paid_by` |
| `quiz_bracket_matches` | `player_a` |
| `quiz_bracket_matches` | `player_b` |
| `quiz_host_log` | `session_id` |
| `quiz_sessions` | `bracket_champion` |
| `quiz_sessions` | `quiz_id` |
| `quizzes` | `created_by` |

**182 indexes had zero scans** at the time of the audit. Nothing was dropped: an idle index can be
guarding a rare delete cascade, and a month of quiet staging traffic proves nothing about production. The second
query in the audit file lists them with sizes when a drop is actually being considered.
