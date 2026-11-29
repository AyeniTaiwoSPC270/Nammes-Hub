# HOD Games: one engine, ten sport presets (2026-11-29)

The organisers' document is a football specification. The edition also runs basketball, volleyball, chess,
scrabble, ludo, FIFA, eFootball, Call of Duty and athletics, and each of those answers "what is a result"
differently. This is the foundation that lets one site hold all ten without a table that means sets on one
page and goals on another.

## The decision

A sport is a **preset**, not a branch in every component. `api/_lib/hodPresets.js` is the whole list:

| Sport | A match is | Segments | Match score | Table points | Prediction |
|---|---|---|---|---|---|
| Football | 2 halves | `Half` ×2 | sum of goals | 3/1/0, GF/GA/GD | scoreline |
| Basketball | 4 quarters, OT | `Quarter` ×4 | sum of points | 2 win / 1 loss, PF/PA | scoreline |
| Volleyball | best of 5 | `Set` ×5 | sets won | 3 win, +1 for a 2-3 defeat, SW/SL | scoreline |
| Chess | N boards | `Board` ×5 | sum of board points (½s) | 2/1/0, board points | win/draw/lose |
| Scrabble | games | `Game` | sum of game scores | 2/1/0, PF/PA | scoreline |
| Ludo | games | `Game` ×3 | sum of game points | 3 win, game points | winner |
| FIFA | 1–2 legs | `Leg` ×2 | sum of legs | 3/1/0 | scoreline |
| eFootball | 1–2 legs | `Leg` ×2 | sum of legs | 3/1/0 | scoreline |
| Call of Duty | series of maps | `Map` ×5 | maps won | 3 win, MW/ML | winner |
| Athletics | event finals | none | placings | edition placement scale | winner |

A preset also carries its icon, default clock, per-player stat vocabulary (goals/key passes, rebounds/fouls,
kills/deaths, board wins, …) and the segment word the desk and the page both use.

## Schema

`20261129160000_hod_sport_presets.sql`:

- `hod_sports.preset text not null default 'football'`, backfilled from the existing slugs. Deliberately
  **not** a check constraint listing the ten — that list belongs to the module, and a constraint would mean a
  migration before an eleventh sport can exist.
- `hod_matches.home_score` / `away_score` become `numeric(6,1)`. Chess is 3.5–1.5 and a `smallint` cannot
  hold it.
- `hod_match_segments (match_id, segment_no, home, away, note)`: quarters, sets, boards, maps, games and legs
  in one table. An unfilled segment is nullable, not a 0–0.
- `hod_match_player_stats (match_id, player_id, segment_no, stats jsonb)`: a whole-match line for football,
  a per-board or per-game line for chess and scrabble. Two partial unique indexes because a null
  `segment_no` in a plain unique constraint would allow three whole-match rows for the same player.

Both tables are public-read/admin-write under the same restrictive MFA loop as the rest of HOD.

## The rules live in one place

- `matchRules(preset)` feeds `groupTable({ rules })`: 3/1/0 for football, 2/1 for basketball, the volleyball
  losing bonus (computed from **this** match's sets, not the cumulative column), chess match points.
- `applyResults`, `sportPlacements` and `deriveBracket` take the same rules, so the bracket's qualifiers are
  the rows the sport page shows. Omitting `rules` keeps the old 3/1/0 behaviour for every existing caller.
- `segmentTotals(preset, segments)` derives a match total: `sum` for quarters/boards/games/legs,
  `segmentsWon` for volleyball and CoD. Half board points round to one decimal.
- `resultPick` accepts fractional results, because a 2.5–2.5 chess tie is a draw. The SQL grading function's
  score arguments were widened to `numeric` for the same reason.

## Prediction points

The document says **3 for the exact score and 1 for the right result**; the edition previously paid 5/2.
`20261129150000` now defines 3/1, and the leaderboards count an exact as a 3-point row. A sport without a
scoreline pays the exact line for the right pick.

## Screens

- Standings columns come from `preset.table.columns` (`StandingsTable`), so volleyball shows SW/SL and chess
  shows board points without a second table component.
- The match centre renders a `SegmentBoard` (halves/quarters/sets/boards/maps) above the lineups.
- The desk labels its score boxes per sport (`Sets won`, `Board points`), steps chess in halves, refuses a
  level score in a sport that cannot draw, and offers a segment sheet that derives the total into the score
  boxes. Publishing still goes through the desk's own compare-and-swap Save.
- Admin → HOD Games → Sports picks the preset; a new sport takes its icon, prediction card and clock from it.

## Not in this pass

- The document's Teams, Players, Awards and Stats pages, sponsor click tracking and the branded result cards.
- A per-player stat entry screen (the table and preset vocabulary exist; the desk does not write it yet).
- Per-sport prediction point values (the edition-wide 3/1 is used for every sport).

## Verification

`npm test`, `npm run lint` and `npm run build` pass locally. The migration is **not applied** to the live
project, and none of this has been seen in a browser: rendering, the segment sheet and the volleyball table
need a Supabase login and a real edition.
