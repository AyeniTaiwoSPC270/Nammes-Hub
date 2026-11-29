# HOD Games — final features

Status: in progress. Items 1–5 are built on `feat/hod-finish`; 6–11 remain. Branding (Archivo/Oswald)
stays deferred by request; the site's current type stack is kept.

The pieces already shipped are #224 (docx pages), #225 (ten sport layouts) and #226 (per-sport
squad and fixture vocabulary). Two columns are not yet in the live database:
`hod_sports.representatives` and `hod_match_segments.seats`
(`20261129180000_hod_representatives.sql`). Everything below assumes that file has been applied.

## What is being built

| # | Feature | New schema | Order |
|---|---|---|---|
| 1 | Past editions / hall of fame | none — reads existing rows | 1 |
| 2 | HOD share link previews | none — new action on the existing `og` handler | 2 |
| 3 | Live vote tallies | `hod_potm_ballots.live_tally` | 3 |
| 4 | Per-match player stats | none — `hod_match_player_stats` already exists | 4 |
| 5 | Match photo gallery | `hod_match_photos` + storage bucket policy | 5 |
| 6 | Ballot / result emails | `hod_notify` opt-in table | 6 |
| 7 | Scorer and card predictions | columns on `hod_predictions` | 7 |
| 8 | Fan accounts and comments | `hod_comments` + profiles linkage | 8 |
| 9 | Form-to-squad signup | none — reads `form_responses`, writes `hod_players` | 9 |
| 10 | HOD edits through the review queue | widen `apply_change_request` | 10 |
| 11 | Four-level boards | `hod_board_games` + `hod_board_seats` | 11 |

Built so far, with what each one changed:

- **1 Hall of fame** — `src/pages/HodHallOfFame.jsx`, `src/lib/hodHall.js` (+ test), route and nav link.
- **2 Share previews** — a `hod-match` type on `api/_lib/handlers/og.js`, the `/r/hod/<id>` rewrite in
  `vercel.json`, and `ShareResult` points at it. No new serverless entry point.
- **3 Live tallies** — `20261129190000_hod_live_tally.sql` (+ rollback), a per-ballot switch on the Fans
  tab, and a live count on the vote page before the reveal.
- **4 Per-match player stats** — `api/_lib/hodPlayerStats.js` (+ test) defines the fields per preset; the
  desk writes a line, the match page prints it under the lineup. Chess and ludo have none by design.
- **5 Match gallery** — `20261129200000_hod_match_photos.sql` (+ rollback), `src/data/hodPhotos.js`, upload
  and delete on the desk, a grid on the match page. Files reuse the `event-gallery` bucket under
  `hod/<matchId>/`, so there is no second set of storage policies.
- **6 Ballot and result emails** — `20261129240000_hod_fan_subscriptions.sql` (+ rollback), an opt-in table
  because a vote and a prediction are anonymous, a signed `hod-notify` worker on `api/system.js` (no new
  function), the `hod_fan` system email, and subscribe/unsubscribe pages. The cron line is commented out
  until the migration is applied.
- **7 Scorer and card predictions** — `20261129210000_hod_prediction_extras.sql` (+ rollback) puts an opt-in
  `prediction_extras` on the match; the bonus (+3 scorer, +1 red card) is computed inside both leaderboard
  functions, so `hod_prediction_points` (the body) is untouched.
- **8 Fan comments** — `20261129220000_hod_comments.sql` (+ rollback), `src/data/hodComments.js` and
  `MatchComments.jsx`. Reads go through a security-definer view because `profiles` is own-row-only.
- **9 Form-to-squad signup** — `20261129230000_hod_signup_forms.sql` (+ rollback): a trigger on
  `form_responses` inserts a `hod_players` row from the mapped questions, name-matched so a resubmission does
  not duplicate a player.
- **10 Review queue** — `20261129270000_hod_review_queue.sql` (+ rollback): `hod_sport`, `hod_team` and
  `hod_player` in the entity check and three explicit-column branches in `apply_change_request`. The Sports and
  Squads tabs submit a request when the signed-in admin is not the owner; a result still writes directly.
- **11 Four-level boards** — `20261129260000_hod_board_games.sql` (+ rollback), `boardSeason` in
  `api/_lib/hodBoardGames.js` (+ test), the board table on the sport page and the game recorder on the Squads
  tab. A sport opts in with `board_games`; the season ranks into the same placements the overall cup reads.

Each is its own commit on `feat/hod-finish`, and each leaves the site working on its own.

## Decisions

- **The hall of fame reads rows, not a snapshot.** An edition is already a row; a champion is
  `overallRows(bundle)[0]`. No archive table, and editing a past result corrects the hall.
- **Share previews go through `/api/og`.** `api/system.js`'s function budget is deliberate
  (AGENTS.md), so this is a new `type` in the existing handler and `PREVIEWS` map, not a new
  serverless entry point. A `hod-match` preview names the two levels and the score, which the
  person sharing has already chosen to publish.
- **A live tally is a column, not a second RPC.** `hod_potm_tally` already refuses to count
  before `revealed_at`; it gains `or live_tally`. The default is false, so the existing rule
  ("a visible tally steers the vote") still holds until an admin opts in per ballot.
- **Per-match player stats are entered on the match page by an admin**, not on the desk's score
  sheet: a goal is a stat, a score is a record, and mixing them would make the compare-and-swap
  save a stat row too.
- **Photos reuse the events pattern** rather than the old single `photo_url` link. The user asked
  for the gallery the events module uses, so a fixture gets many photos and the link stays as a
  fallback for editions that already have one.
- **Fan comments require a real account.** Anonymous comments on a WhatsApp-linked page are a
  moderation problem with no author to act on. Comments therefore require signing in with the
  site's existing Supabase auth, and are moderated from the Fans tab.
- **Prediction extras are opt-in per match.** A scorer pick on a chess match is a question with
  no answer, so the match desk decides whether scorers/cards are asked at all.
- **Review-queue coverage is for content edits, not scores.** Sports, teams and players go
  through the queue; a match result stays direct, because a score waiting for approval during a
  live match is the reason the HOD tables bypassed it in the first place.
- **A four-level board is a separate table.** It is not `hod_matches` with four sides: the
  existing match, table and bracket are two-sided by construction, and a four-way result needs
  its own rows. It contributes to the overall table through the same placement points.

## Verification

`npm test`, `npm run lint`, `npm run build` per feature. Nothing here can be checked visually
without a Supabase login and a seeded edition; dark mode and 390px stay unverified.
