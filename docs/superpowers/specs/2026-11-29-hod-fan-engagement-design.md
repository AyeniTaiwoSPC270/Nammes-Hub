# HOD Games — fan engagement design

Date: 2026-11-29
Status: agreed shape, spec for review

Adds three things around the tournament that already ships: a Player of the Match vote, a score-prediction
league, and a photo-folder link per match. All three are reachable by a student who has no account, because
the audience is a WhatsApp group and not the signed-in member base.

## Goal

A student who never signs in can tap a link after a match and vote for a player, predict the next card before
kick-off, and find the pictures afterwards. The Hub gains a reason to be opened between matches without the
tournament pages becoming a social network: no comments, no profiles, no free text outside a moderated
write-in.

## Decisions

| Question | Decision |
|---|---|
| Who can vote / predict | Anyone with the link. No account, no login redirect. |
| Repeat votes | One per device per match, by hashed device token |
| Ballot | Admin shortlists 3–4 players, plus an "other" write-in |
| Write-ins | Never public as text; an admin promotes one into the result or deletes it |
| Prediction scoring | Exact score 5; correct result 2; nothing otherwise |
| Leaderboard identity | Nickname + level, chosen once on the device |
| Prediction lock | Server-side: match no longer `scheduled`, or kick-off has passed |
| Public writes | Through `api/submit-public.js` (Turnstile + service role). No new Vercel function |
| Kill switch | `feature_flags.hod_fan`, seeded **off**, independent of `hod_games` |
| Photos | One Drive folder per match, `hod_matches.photo_url` holds the link |
| Admin surface | Seventh tab, **Fans**, on `/admin/hod-games?tab=fans` |

## Shared spine

### Anonymous write path

`api/submit-public.js` already verifies Turnstile, checks a pause flag, and inserts with the service role.
Fan writes join it as new types rather than a second endpoint:

- `hod_vote` — `{ matchId, nomineeId | writeIn, device }`
- `hod_prediction` — `{ editionId, device, nickname?, level?, predictions: [{ matchId, homeScore, awayScore }] }`

The handler never trusts an identity from the payload: the device token is hashed and the hash is the only
identity stored. A payload cannot choose its entrant id or another device's hash for a read. It re-reads the
match, its sport and the edition from the database, so a request cannot point a prediction at another
edition's fixture or vote on a match that has not finished.

### Device identity

- The browser mints `crypto.randomUUID()` on first use, stores it under `nammes-hod-device`, and sends it.
- The server stores `sha256(token)` hex. The raw token is never written to the database.
- A cleared browser is a new voter, and that is accepted. IP addresses are worse: the venue and the hostel
  share them, so an IP rule blocks the many to stop the few. No IP is stored; it is passed to Turnstile only.

### Kill switch

`hod_fan` gates the three fan pages, the leaderboard RPC and the handler's writes. It does **not** gate the
admin Fans tab, and turning it off does not take the scoreboard down — `hod_games` stays the tournament
switch. Both are seeded off in their migrations; `hod_fan` is flipped only once a ballot exists.

## Data

All tables are prefixed `hod_`. The two ballot tables are public-select — a vote page has to show the
shortlist before anyone can vote, and neither holds an identity. The three tables that do carry an identity
(`hod_potm_votes`, `hod_prediction_entrants`, `hod_predictions`) are **not public-select at all**: no anon
grant, no anon policy, and reads leave only through the aggregate RPCs below. Admin writes are gated by
`is_admin()`.

### `hod_potm_ballots`

| column | type | notes |
|---|---|---|
| `match_id` | `uuid` pk → `hod_matches` cascade | one ballot per match |
| `closes_at` | `timestamptz not null default now() + interval '24 hours'` | admin may extend |
| `revealed_at` | `timestamptz` | null until the admin reveals the winner |
| `created_at` | `timestamptz not null default now()` | |

### `hod_potm_nominees`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `match_id` | `uuid` fk → ballots cascade | |
| `player_id` | `uuid` fk → `hod_players` `on delete set null` | the link to the squad |
| `display_name` | `text not null` | snapshot, 1–60 chars, so a deleted player keeps a readable result |
| `sort` | `smallint not null default 0` | |

### `hod_potm_votes`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `match_id` | `uuid` fk → ballots cascade | |
| `nominee_id` | `uuid` fk → nominees cascade | null when this is a write-in |
| `write_in_name` | `text` | null when this is a nominee; 2–40 chars otherwise |
| `device_hash` | `text not null` | `check (device_hash ~ '^[a-f0-9]{64}$')` |
| `created_at` | `timestamptz not null default now()` | |
| unique | `(match_id, device_hash)` | one vote per device per match |
| check | `(nominee_id is null) <> (write_in_name is null)` | exactly one choice |

### `hod_prediction_entrants`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `edition_id` | `uuid` fk → editions cascade | |
| `device_hash` | `text not null` | same 64-hex check |
| `nickname` | `text not null` | 2–20 chars |
| `level` | `smallint not null` | `check (level in (100,200,300,400,500))` |
| `hidden` | `boolean not null default false` | admin moderation; hidden entries leave the leaderboard |
| `created_at` | `timestamptz not null default now()` | |
| unique | `(edition_id, device_hash)` | one entrant per device per edition |

### `hod_predictions`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `entrant_id` | `uuid` fk → entrants cascade | |
| `match_id` | `uuid` fk → matches cascade | |
| `home_score`, `away_score` | `smallint not null` | `check (between 0 and 99)` |
| `created_at`, `updated_at` | `timestamptz` | touch trigger |

Unique `(entrant_id, match_id)`: one prediction per fixture, editable until lock.

### `hod_matches.photo_url`

`text`, nullable, `check (photo_url is null or photo_url ~ '^https://')`. The album link, nothing else.

### RPCs

- **`hod_potm_tally(p_match uuid)`** → `(nominee_id uuid, display_name text, votes bigint)` for nominees
  only, ordered by votes then `sort`. Returns nothing unless `revealed_at` is set and `hod_fan` is on.
  Write-in votes are omitted; promoting one is what makes it public. Execute is granted to `anon` and
  `authenticated`.
- **`hod_potm_winners(p_edition uuid)`** → `(match_id, display_name, votes)`, the winning name per revealed
  match, so a fixture row can print `POTM · …` without a tally call per row. Gated the same way.
- **`hod_leaderboard(p_edition uuid)`** → `(nickname text, level smallint, points int, exacts int,
  played int, "position" int)` for non-hidden entrants, ordered points, exacts, earliest entry. Gated on
  `hod_fan`, except for an admin (the Fans tab still needs the board when the public switch is off).
  Predictions are never returned. Execute is granted to `anon` and `authenticated`.
- **`hod_my_leaderboard(p_edition uuid, p_device_hash text)`** → the reader's own leaderboard row, so the
  page can append them outside the top 50 without exposing a device id on the public board.
- **`hod_my_predictions(p_edition uuid, p_device_hash text)`** → the device's own picks and nickname, used
  to prefill the card. The hash is the bearer secret; no other entrant is reachable from it.
- **`hod_potm_promote(p_match uuid, p_name text)`** → creates a nominee from a write-in name and moves every
  matching vote onto it, so the promoted name joins the tally. Gated on `is_admin()`.

Moderation of the shortlist reads the ballots, nominees and votes tables directly: an admin has select on
all three, and grouping write-ins with `normaliseWriteIn` in the browser is the same fold the promotion
function applies. There is no separate admin RPC.

All functions are `security definer` with `set search_path = public`. `hod_potm_promote` is granted to
`authenticated` only and checks `is_admin()` itself; the public ones are granted to `anon` and
`authenticated`. The identity tables grant nothing to `anon`.

Grants on the tables, in addition: `authenticated` gets select/insert/update/delete on ballots and nominees,
select/update on entrants (hide or rename), and select/delete on votes (remove a junk write-in). Predictions
get no authenticated grant — the leaderboard RPC is the only read, and the service role is the only writer.

## Scoring

The arithmetic lives in SQL, next to the leaderboard, as an immutable helper
`hod_prediction_points(pred_home, pred_away, actual_home, actual_away)` returning `int`:

- **5** when both predicted scores equal the final scoreline.
- **2** when the result sign matches (home win, away win or draw).
- **0** otherwise.

A JS copy would have no caller — the browser never scores anything — and the two copies would eventually
disagree. The migration test pins the two constants and the sign branch instead.

- Only `status = 'final'` matches score. A final settled on penalties is scored on its 90-minute scoreline:
  a 1–1 final is a draw for prediction purposes, and nobody is asked to predict a shootout.
- Ties on the leaderboard are broken by exact hits, then by the earlier `created_at`.
- A prediction may be edited until the lock; after that the row is unreachable from the browser, and the
  handler refuses it even if a stale page still submits.

## Public

### `/hod-games/vote/:matchId`

- Both teams, the stage, the score, and the shortlist (name, jersey, level, captain marker).
- One radio choice plus an optional "Other" name; Turnstile; one submit.
- `hod_fan` off → redirect to `/hod-games`.
- No ballot, voting closed, or already revealed → a plain "voting has closed" state with the result once it
  exists, never a disabled form with no explanation.
- Already voted on this device → "You have already voted on this match", no second write.
- After the reveal: the winner and the vote counts, plus the match link.

### `/hod-games/predict`

- The edition's fixtures grouped by day, open fixtures first. Each row takes two small number inputs.
- First visit asks for nickname and level; after that the entry is read from the device.
- Locked rows are visibly locked and say why ("started", "final", "no kick-off time").
- One **Save predictions** button submits the whole changed set in one request; a refusal names the fixture
  that blocked it and writes nothing.
- A fixture with no kick-off time stays open until it is marked live, and the Fans tab warns the admin that
  such a fixture has no defensible lock.

### `/hod-games/leaderboard`

- Top 50 plus the reader's own row if outside it. Nickname, level, points, exact hits, played.
- Empty state until the first match is final.
- Updates on the same 15-second refetch while a match is live, and on focus.

### Match row additions

- A **Player of the Match** line when a ballot is revealed (`POTM · Eniola Soyemi`).
- A **Photos** link when `photo_url` is set, opening in a new tab with `rel="noreferrer noopener"`.
- A small **Predict** link on scheduled fixtures, to the predict page anchored at that match.

## Admin — Fans tab

Tab id `fans`, seventh in `HOD_TABS`; lazy-loaded like the other non-default bodies. Three sections:

1. **Player of the Match** — matches with a ballot: nominees with counts, write-in rows with counts, a
   promote action, a delete for junk write-ins, close/extend and reveal. Creating a ballot starts with
   "Nominate" on the Desk card, where the scorer already knows who played.
2. **Prediction league** — the leaderboard, exact hits, a hide/rename action per entrant, and any fixture
   without a kick-off time flagged as an unsafe lock.
3. **Photos** — a table of fixtures with a `photo_url` field, showing the folder naming template inline.

The Desk gains one panel per final match: nominate up to four players, create the ballot, copy the vote link.
Scoring stays the Desk's job; moderation stays in Fans.

## Folder convention

`HODG-<year>_<YYYY-MM-DD>_<sport-slug>_<stage>-<slot>_<home-level>-v-<away-level>`

Example: `HODG-2026_2026-12-01_football_semi-1_300-v-400`. Files inside are `001_<caption>.jpg`,
`002_<caption>.jpg`, so a folder sorts in shooting order. Written into `ADMIN.md` next to the Photos section
so the media team and the admin read the same rule.

## Anti-abuse and privacy

- Turnstile on every write, with the existing rollout behaviour: no site key configured means the check is
  skipped; a site key with no secret refuses rather than silently skipping.
- One vote per `(match, device_hash)` and one prediction per `(entrant, match)` enforced by unique indexes,
  not by the UI.
- A batch prediction is validated in full before any row is written.
- Write-in text is trimmed, control characters stripped, casing and spacing folded for tallying, and never
  rendered publicly unless promoted.
- Nicknames are trimmed, length-bounded, and hideable by an admin. A hidden entrant's predictions still score
  nothing on the public table.
- The raw vote and prediction tables are unreadable by `anon`; only aggregates leave through the RPCs.

## Failure modes

| Failure | Behaviour |
|---|---|
| `hod_fan` off | The three pages redirect; handler refuses writes; leaderboard RPC returns nothing |
| No ballot for a final match | No vote link; Desk shows "Nominate" |
| Voting after `closes_at` or after reveal | 409, page says voting has closed |
| Duplicate device vote | 409 "You have already voted on this match" |
| Duplicate entrant device | Existing entrant is reused, not duplicated; its nickname is not renamed by a later request |
| Prediction after kick-off | The whole batch is refused and names the fixture |
| Fixture without a kick-off time | Stays open until marked live; Fans tab warns |
| Turnstile missing / failed | No write, same rule as contact and forms |
| Write-in is only punctuation | Rejected before insert |
| Promoted name already a nominee | Promotion is a no-op that returns the existing nominee |
| Photo URL not https | Rejected by the column check and the form |
| Two admins reveal at once | Last write wins; the tally is a read, so nothing corrupts |

## Testing

- **`api/_lib/hodFan.test.js`** — `normaliseWriteIn` folds case, spacing and punctuation; `validateVote`
  rejects both/neither choice and over-long names; `validateEntrant` bounds the nickname and level;
  `validatePredictions` bounds scores, rejects a duplicated fixture in one batch, and refuses a batch
  containing a locked fixture.
- **`api/_lib/submitPublic.test.js`** — new types: verified vote inserts, duplicate device is 409, closed
  ballot is 409, `hod_fan` off is 503, unverified is 403, locked prediction batch writes nothing.
- **`supabase/migrations.test.js`** — the five tables and `photo_url` exist; the three identity tables have
  **no** anon select grant; `hod_fan` seeds false; both public RPCs are `security definer` and granted to
  anon; `hod_prediction_points` still awards 5 for exact and 2 for the right sign; the unique indexes exist.
- **`src/data/hodFan.test.js`** — the device token is read once and hashed server-side only (source scan);
  no client helper decides `hidden` or `revealed_at`.
- **`src/lib/hodAdminTabs.test.js`** — seven tabs, `fans` round-trips.
- **`src/lib/hodFanIcons`** — none needed; `how_to_vote`, `military_tech`, `photo_library`, `trophy` and
  `share` already load.
- `npm test`, `npm run lint`, `npm run build`.

## Files touched

| File | Change |
|---|---|
| `supabase/migrations/20261129130000_hod_fan_engagement.sql` | Five tables, `photo_url`, RLS, grants, RPCs, audit triggers, `hod_fan` flag |
| `supabase/rollbacks/20261129130000_hod_fan_engagement.rollback.sql` | Drop in reverse, delete the flag |
| `api/_lib/hodFan.js` + test | Pure validation and write-in normalisation |
| `api/submit-public.js` + test | Two new types and their rules |
| `src/data/hodFan.js` + test | Fan reads, RPC calls, vote/prediction submission, flag hook |
| `src/pages/HodVote.jsx`, `HodPredict.jsx`, `HodLeaderboard.jsx` | The three public screens |
| `src/components/hod/PotmVote.jsx`, `PredictionBoard.jsx`, `PotmResult.jsx` | Ballot, prediction rows, revealed result |
| `src/components/hod/MatchRow.jsx` | POTM line, Photos link, Predict link |
| `src/pages/HodGames.jsx`, `HodSport.jsx` | Entry points to predict and the leaderboard |
| `src/pages/admin/hod/HodFansBody.jsx` | The seventh tab |
| `src/pages/admin/hod/HodDeskBody.jsx` | Nominate panel and vote-link copy |
| `src/lib/hodAdminTabs.js` + test | `fans` tab |
| `src/App.jsx` | Three public routes |
| `scripts/backup-database.mjs` | Five tables |
| `ADMIN.md` | Folder template and the Fans tab |

## Out of scope

- Google Drive API, automatic folder creation, or uploads into Supabase storage.
- Push or email notifications for a new ballot or a result.
- Prizes, or wiring the prediction winner into the awards module.
- Fan accounts, profiles, comments or a chat.
- Live vote counts before the reveal (a visible tally steers the vote).
- Prediction of scorers, cards or penalties.
- Per-match lineups; the ballot uses the squad list that already exists.

## Verification limits

`npm test`, `npm run lint` and `npm run build` can be verified locally. Everything else needs a real
Supabase project and, for the device rules, two physical devices:

- Turnstile cannot be exercised without the site key and secret, and its failure path has only ever been
  faked in tests.
- The leaderboard and tally SQL is asserted by migration text and unit tests, not executed against Postgres.
- Anonymous duplicate detection, the vote page on a 390px phone, and the reveal state have not been seen in a
  browser.
- The folder convention is a document, not code; no Drive permission is verified by the build.

## Prediction shapes, per sport (added 2026-11-29)

A scoreline is the right card for football, basketball, volleyball and scrabble, and the wrong one for chess: a
chess player has no score to predict, only win, draw or lose. `hod_sports.prediction_kind` is that decision, one
of `score`, `outcome` (`home` | `draw` | `away`) or `winner` (no draw button), and the Sports tab edits it. A new
sport's default follows its slug (`chess` → outcome, `ludo`/`athletics` → winner, everything else → score).

**One row stores one shape.** `hod_predictions.home_score`/`away_score` became nullable and `pick` was added, with
`hod_predictions_shape` enforcing `(pick is null) <> (home_score is null)` and both scores null together. A row
that carried half a scoreline would grade as a wrong answer instead of failing where it was written.

**Grading stays 5 and 2.** A scoreline pays 5 exact and 2 for the right result, as before. An outcome sport has no
partial credit, so the right pick pays 5 and the wrong one 0 — there is nothing closer to be right about. The
leaderboard counts an `exact` as any 5-point row, which is the same rule for both shapes.

> Superseded 2026-11-29: the organisers' document specifies 3 for an exact and 1 for the right result, and
> `20261129150000_hod_prediction_kind.sql` now scores that way (the actual scores became `numeric` at the same
> time, for a 3.5 chess result). See `2026-11-29-hod-sports-presets-design.md`. `hod_prediction_points`
took a new six-argument signature (`pred_kind`, `pred_pick`, two predicted scores, two actual scores); the old
four-argument function is dropped rather than left installed, because two answers to one question is how the
leaderboard and the card drift apart.

**`hod_my_predictions` needed a drop, not a replace.** Its return type gained `pick`, which `create or replace`
refuses, so the migration drops it, recreates it and re-issues its grant — a dropped function does not come back
with its privileges.
