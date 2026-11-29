# HOD sport identities

Status: built on `feat/hod-sport-identities` (see "As built" below). Supersedes the "one page, ten presets" assumption in
`2026-11-29-hod-sports-presets-design.md`. Prerequisites already shipped in #224: the
Statistics, Teams, Players and Awards pages, `api/_lib/hodStats.js`, and the `hod_awards`
table. This plan is what makes those pages read differently per sport instead of through one
shared shell.

## The problem

The preset work gave each sport its own *rules*: chess scores halves, volleyball counts sets,
basketball plays quarters. But every sport page renders the same tree:

```
icon header → standings table → FixtureList → Squads card → Bracket
```

Only labels, table columns and segment names change. So scrabble reads as football with a
"PF/PA" table, chess reads as football with a "Board pts" column, and the squads card shows
roster names above a table that only counts points. A visitor cannot tell the ten sports apart
from the layout.

The docx is a football specification; applying it to every sport is the bug. Volleyball has
sets, basketball has quarters, chess has boards, scrabble has rep scores, ludo has games,
CoD has maps, athletics has no matches at all. Each sport is a **page**, not a label.

## Decisions taken

- **Different layout per sport.** Each sport gets its own page composition and scoreboard
  components, not one shell with a different column set.
- **Representatives vary by sport and the admin decides.** `hod_sports.representatives`
  (a new column) is how many people a level fields in that sport: one or two for the board
  games, a full side for football and basketball. Defaults come from the preset; the admin can
  change any of them. The roster stays the roster: `representatives` decides how many seats a
  level has, `hod_players` decides whose names fill them.
- **Names are back, and they come from `hod_players`.** An earlier draft of this plan had
  seats numbered only ("Rep 1", "Rep 2"); that was reversed when the Players page shipped in #224
  with real student names. A seat's label is the roster name for that level when `hod_players`
  has one and the numbered fallback when it does not. **No name column is added to `seats` or to
  `hod_sports`** — `hod_players` is already the one place a student's name lives (POTM voting and
  match events read it too), and a second copy inside jsonb would be a name that can go stale
  without the roster changing. `representatives` is a *count*; the roster is the *who*.
- **A seat may name its player, by id.** `seats[].playerId` is optional and validated against
  the same level's roster by `cleanSeats`; a seat that names nobody is a numbered seat, which is
  a real state (a rep who has not been entered yet), not an error. `hod_match_player_stats` still
  gets no UI — per-match individual scoring is a separate pass.
- **A board is still two levels, never four.** Scrabble and ludo seat `2 × representatives`
  people: two levels of one rep each, or two levels of two reps each. That keeps the existing
  home/away match, table and bracket. A genuine four-level board (one player from four
  different levels) is a different model with its own results table and is **not** in this
  pass — say if that is what you meant and it becomes its own plan.

## Schema

New migration `20261129180000_hod_representatives.sql` (+ rollback). It is `180000`, not the
`170000` an earlier draft named: that timestamp is now taken by
`20261129170000_hod_awards.sql`, merged in #224 and not yet applied to the live project. Two
migrations cannot share one version.

```sql
alter table public.hod_sports
  add column representatives smallint not null default 1
    check (representatives between 1 and 15);
```

```sql
alter table public.hod_match_segments
  add column seats jsonb not null default '[]'::jsonb
    check (jsonb_typeof(seats) = 'array');
```

`seats` is the board's detail: for ludo the four finishing places (level, rep, place, rank
points) and for scrabble the reps' raw scores. `home`/`away` stay the derived level totals, so
every existing total, table and share card keeps working. Handlers validate and cap it; the
pure sanitiser is `cleanSeats` in `api/_lib/hodBoardGames.js`, next to the scoring it feeds.

Names are deliberately not part of a seat's stored shape beyond the optional `playerId`. The
page resolves the id against `hod_players` for that level on read, so renaming a student on the
Players page renames them on a ludo board too, and a deleted roster row leaves a numbered seat
rather than a name nobody owns.

Backfill by preset: football 11, basketball 5, volleyball 6, chess 5, scrabble 2, ludo 2,
fifa 1, efootball 1, cod 4, athletics 1. Comment points at `hodPresets.js`.

### Five levels, four seats

There is no bye to invent. `generateFixtures` builds **every pair once**, not rounds, so five
levels produce ten group matches and every level plays four. The knockout takes the top four
(`format.qualifiers`), which is already the default. The only case that would need a bye is a
four-way board, and that is out of scope — a board here is always two levels.

`api/_lib/hodPresets.js` gains `representatives` per preset and `cleanRepresentatives(value)`,
`representativeLabel(value)` ("Board", "Rep", "Pair", "Player") so the desk and the page say
the right word. `presetFor(...).representatives` is only a default — the row wins.

Segments stay the whole detail store. No new tables.

## The ten identities

Each row is a distinct page composition. "Primary" is the first thing under the header.

| Sport | Primary content | Match scoreboard | Table / order | Deliberately absent |
|---|---|---|---|---|
| Football | Next fixture + countdown | Half-by-half scoreline | P W D L GF GA GD Pts | — (this is the reference layout) |
| Basketball | Quarter box score per match | Q1…Q4, OT, running total | P W L PF PA PD Pts | halves, draws, "goals" |
| Volleyball | Set ladder, one line per match | Set scores as a chain, sets won | P W L SW SL Pts, bonus marked | goals, aggregate |
| Chess | Board grid (one card per board) | 1 / ½ / 0 per board, board points total | Board points as halves, match pts | any time-based language |
| Scrabble | Rep score board | Tile-style score per rep, summed | Ranked by points, not W/D/L first | halves, sets, brackets |
| Ludo | Finishing order per game | 4 seats, places 1–4, rank points 4/3/2/1 summed per level | Race on game points | draws, brackets |
| FIFA | Tie card with legs | Leg 1 / leg 2, aggregate, pens | Group table + bracket | quarters, sets |
| eFootball | Knockout ladder | Per-leg strip, "who advances" | No league table when the format is knockout | group table |
| Call of Duty | Map series strip | Best-of-5, round score per map, maps won | Series table, no draws | halves, legs |
| Athletics | Event sheet | Placing + mark per event, no head-to-head | Placement points by level | fixtures, brackets, tables |

Football and FIFA/eFootball must not collapse into the same page: FIFA carries the aggregate
tie card as the primary object; eFootball is a ladder with no table.

## Pure logic

One module, `api/_lib/hodBoardGames.js` (pure, shared by desk and pages), so the page and the
desk cannot disagree about a level's total:

```js
rankPoints(place)                  // 1st 4, 2nd 3, 3rd 2, 4th 1 — ludo's table
seatsToTotals(seats)               // { home, away } summed from seats[].side
cleanSeats(input, { reps, roster })// drops unknown sides, caps seats at 2 × reps, 1..4 places,
                                   // keeps playerId only when it is in that level's roster
scrabbleTotals(reps)               // per-level sum of its reps' scores
```

`seats` entries are
`{ side: 'home' | 'away', rep: 1 | 2, playerId?: string, place?: 1..4, score?: number }`.
For scrabble `score` is the rep's word-game score; for ludo `place` is the finishing position
and `rankPoints(place)` is what `side`'s total adds. A half-entered game (two seats, two
empty) is skipped, never counted as 0. `playerId` is a label only: it must not reach any
arithmetic, and `cleanSeats` drops one that is not in the same level's roster instead of
repairing it.

## Components

New folder `src/components/hod/sport/`:

```
SportShell.jsx           // shared header + slot rendering; takes a layout id
FootballMatchday.jsx
BasketballBoxScore.jsx
VolleyballSetLadder.jsx
ChessBoards.jsx
ScrabbleWordBoard.jsx
LudoGamePoints.jsx
FifaTieCard.jsx
EfootballLadder.jsx
CodMapSeries.jsx
AthleticsEventSheet.jsx
RepresentativesCard.jsx  // level, count, and the roster names where entered
seats.js                 // seatLabel(seat, roster) — name, else `Rep <n>`
```

`src/lib/sportLayout.js` (pure) maps preset slug → layout id and to the section list the page
renders, so `HodSport.jsx` stays a dispatcher rather than a switch with ten inline branches:

```js
export const SPORT_LAYOUT = {
  football: 'matchday', basketball: 'boxscore', volleyball: 'setladder',
  chess: 'boards', scrabble: 'wordboard', ludo: 'gamepoints',
  fifa: 'tiecard', efootball: 'ladder', cod: 'mapseries', athletics: 'eventsheet',
}
export function sportLayout(sport) { ... }
export function sportSections(sport) { ... }   // ['scoreboard','table','fixtures','bracket']
```

`HodSport.jsx` becomes: resolve sport → resolve layout → render `<SportShell>` with the
layout's own body. `FixtureList`, `MatchRow`, `StandingsTable` and `Bracket` stay as shared
primitives but are only used by the layouts they suit.

`SportCard` on the hub gets the sport's own accent glyph and a one-line summary in that
sport's vocabulary ("Best of 5", "5 boards", "2 boards per level"), from the preset.

## Admin

- `HodSportsBody`: representatives number field next to the preset picker, hinting at the
  preset default; saving writes `representatives`. The form must say plainly that the number
  is a cap, not a roster — entering three reps on a sport whose level has two named players
  leaves the third seat unnamed.
- `HodDeskBody` / `MatchSegmentsPanel`: per-layout entry, not one numeric grid:
  - chess: three buttons (1 / ½ / 0) per board per side;
  - scrabble: one score box per rep, labelled with the roster name where that seat is named and
    "Rep 1", "Rep 2" otherwise, with the seat count from `representatives`; the level's total is
    written to the segment as the sum, the reps to `seats`;
  - ludo: the four seats' finishing order (1st–4th) for each game, each seat picked from its
    level's roster or left unnamed; rank points 4/3/2/1 are summed per level into the segment,
    the order goes to `seats`;
  - cod/volleyball: round score per map/set, winner derived;
  - basketball: quarter scores;
  - athletics: event, mark, place.
  All of these write the same `hod_match_segments` rows, so the public page and the desk
  cannot disagree about a match total.
- Match desk score boxes keep deriving from segment totals (`segmentTotals`), which already
  handles sums vs segments-won.

## Explicitly out of scope for this pass

- Sponsor click tracking and the Archivo/Oswald branding. Both were deferred by decision, not
  forgotten, and neither belongs to a sport layout.
- Per-player, per-match stat entry (`hod_match_player_stats` still has no UI). The Players page
  now shows names, but its numbers stay goals, POTM wins and cards.
- Predictions per sport beyond the existing shapes.

The docx's Teams, Players, Awards and Statistics pages are **done** (#224) and are no longer
out of scope here; this plan changes how they *read* per sport, not whether they exist.

## As built

- Migration is `20261129180000_hod_representatives.sql`. It is **not applied** to the live
  project, so every sport reads as the column default there until it is.
- `cleanSeats`, `rankPoints`, `seatsToTotals`, `scrabbleTotals` and `seatOrder` live in
  `api/_lib/hodBoardGames.js` with `hodBoardGames.test.js`.
- `sportLayout.js` + `sportSections` (with `SPORT_SECTIONS`) are the page compositions;
  `SPORT_LAYOUT_BODIES` in `src/components/hod/sport/index.js` maps them to components and a
  test asserts the two lists agree.
- Seat names come from `src/components/hod/sport/seats.js` (`seatLabel`, `rosterBySide`), which
  resolves a `playerId` only against its own side's roster.
- `HodSport.jsx` reads every segment for the sport in one query and hands the layouts a `ctx`;
  the desk's segment entry is `MatchSegmentSheet.jsx` (chess 1/½/0 buttons, scrabble rep score
  boxes, ludo finishing places), replacing the old `MatchSegmentsPanel`.
- `SportCard` on the hub now prints `presetSummary(sport.preset)` beneath the status line.
- Checks run: `npm test` 181 files / 2665 tests, `npm run lint` exit 0 (86 pre-existing
  warnings), `npm run build` succeeds. **Nothing was viewed in a browser** — the ten layouts,
  dark mode and the mobile width are unverified without a Supabase login and a seeded edition.

## Verification

- `npm test` — existing preset/standings/format suites plus new tests:
  `sportLayout.test.js` (every preset has a layout and unique primary section),
  `hodPresets.test.js` additions (representative defaults and cleaner),
  `hodBoardGames.test.js` (rank points, seats summing, a partially entered board skipped,
  two-rep scrabble total, four-seat ludo total),
  `seats.test.js` (a named seat renders its name, an unnamed one renders `Rep 1`, a `playerId`
  absent from the level's roster falls back to the number), `hodStandings` unchanged.
- `npm run lint` exit 0, `npm run build` succeeds.
- Nothing here can be visually verified without a Supabase login and a seeded edition; say
  so, do not claim the pages were seen.
