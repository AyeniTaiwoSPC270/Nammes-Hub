# HOD Games — match centre, clock and predictions by sport

Status: implemented in `20261129140000_hod_match_centre.sql`, `api/_lib/hodClock.js`, `src/pages/HodMatch.jsx`.

## What it adds

- `/hod-games/match/:matchId` — the page a fixture row or a live-strip card opens. Scoreboard, both squads,
  the scoring timeline, match facts, the photos folder, the share card, and the POTM vote when it is open.
- A real match clock, configured per sport and driven from the desk (start, pause, next period, added time,
  reset). Shown on the live strip, the match page and the desk.
- A match event log (goal, own goal, penalty, yellow, red, point, set, note) written by the desk and read by
  the public timeline.
- The prediction card grouped into one tab per sport, with the final score and the points each closed pick
  earned shown on the row.
- A goal flash on a live row when the polled score increases, and a share sheet that carries the match-centre
  link next to the result card.

## Schema decisions

**The clock is banked, never ticked.** `clock_offset_seconds` is time accumulated before the current run;
`clock_started_at` plus `clock_running` describe the run itself. A stored ticker would need a writer, and the
writer would be a browser tab that is throttled the moment it is backgrounded. Every screen derives the same
number from `clockState`, so a phone that wakes up after ten minutes reads 35:12 rather than 25:12.

**The period length belongs to the sport.** `hod_sports.clock_periods` × `hod_sports.clock_minutes`, with
`0` meaning "not timed" (volleyball, chess). Football 2×45 and basketball 4×10 are different shapes on purpose.
A per-match length would let two fixtures in the same competition disagree about what a half is.

**`clock_added_minutes` is stoppage announced on the current period, not extra time.** It displays as
`45:00 +3` and the clock holds there until the desk advances the period. A knockout that needs 2×15 is modelled
as added minutes on the last period; a fifth period would make `periodLabel` invent a name no sport uses.

**Events are a table because a scoreline cannot carry them.** The minute, the player and the kind are the
things a fan reads on the timeline, and none of them fit on `hod_matches`. `player_id` and `team_id` are
`on delete set null`: removing a player from a squad must not erase the record of a goal.

**The clock is written through the score's compare-and-swap.** `saveMatchFields` is `saveMatchResult`, and the
desk card is keyed on the match id rather than `updated_at`. Keying on `updated_at` was correct while scores
were the only write; a clock write would have remounted a card and taken a half-typed score with it.

## Vote links

Before this, no public surface linked to `/hod-games/vote/:id` — the ballot page existed but only the admin
desk knew its URL. Fixture rows and the match page now show a Vote link when the ballot is open.
`openBallotMatchIds` applies the same three conditions the vote handler does (match final, not revealed,
deadline ahead), so a visible link is never a button that ends in "voting has closed".

## Scoring mirrors SQL

`predictionPoints` in `api/_lib/hodFan.js` is the page's copy of `hod_prediction_points`. It exists because a
row needs one number and the SQL is set-returning; `hodFan.test.js` pins the constants to the migration text.

## Not verified

- No match has been played with this clock. The maths is unit-tested; the feel of a 15-second poll with a
  one-second local tick, and whether ten phones keep up at the venue, needs a real room.
- The vote links, the share sheet on a real handset and the goal flash were not seen in a browser. They need a
  Supabase login and a live edition.
