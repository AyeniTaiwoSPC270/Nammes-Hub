# HOD Games — design

Date: 2026-11-29
Status: agreed, ready to plan

## Goal

The department's HOD Games — five levels (100–500), a set of sports, group stages and
knockouts — gets a public home on the hub: fixtures, live scores, squads, standings, a winner per
sport, and an overall level points table. Any admin can score a match from a phone at the venue and
the page reflects it within seconds.

The games are **already partly played** when this is built, so the admin screens must accept past
results as ordinary fixtures. Nothing here assumes the tournament starts clean.

## Decisions

| Question | Decision |
|---|---|
| Shape | Editions → sports → level teams → squads → matches, plus placements and sponsors |
| Overall champion | Sum of placement points across all sports (default 1st 5, 2nd 3, 3rd 1) |
| Fixtures | Generated from each sport's format, then freely editable by hand |
| Five-level wrinkle | `entry = 'knockout'` levels skip the group stage; knockout size = those levels + `qualifiers` |
| Third place | A real fixture between the two beaten semi-finalists |
| Who scores | Any admin, from a phone, direct write — no review queue |
| Live updates | 15-second refetch while a match is `live`, plus refetch on focus |
| Server code | **No new Vercel function.** Supabase reads/writes under RLS, like events and forms |
| Shared logic | `api/_lib/hodFormat.js` and `api/_lib/hodStandings.js`, pure and browser-imported |
| Kill switch | `feature_flags` key `hod_games`, seeded **off** |
| Public route | `/hod-games` and `/hod-games/:sport` |
| Admin route | `/admin/hod-games`, six tabs |

## Data

All tables are prefixed `hod_`. Every table is public-select and admin-write; the exact policies are
in [Permissions](#permissions).

### `hod_editions`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | `gen_random_uuid()` |
| `slug` | `text not null unique` | `check (slug ~ '^[a-z0-9-]+$')` |
| `name` | `text not null` | "NAMMES HOD Games 2026" |
| `tagline` | `text` | one line under the title |
| `starts_on`, `ends_on` | `date` | **dates, not timestamps** — an edition is a run of days, and `new Date('2026-11-30')` is UTC midnight (see `calendarDates.js`) |
| `is_current` | `boolean not null default false` | one current edition, via `create unique index ... where is_current` |
| `placement_points` | `jsonb not null default '{"1":5,"2":3,"3":1}'` | sanitised to integer keys 1–5, values 0–20 |
| `created_at`, `updated_at` | `timestamptz` | |

### `hod_sports`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `edition_id` | `uuid` fk → `hod_editions` `on delete cascade` | |
| `name` | `text not null` | "Football", "Athletics — 100m" |
| `slug` | `text not null` | unique per edition |
| `icon` | `text not null default 'trophy'` | must be in `index.html`'s `icon_names=`; the admin picker is a closed list, like `KIND_ICON_CHOICES` |
| `sort` | `smallint not null default 0` | display order |
| `format` | `jsonb not null` | see below; sanitised by `sanitizeSportFormat` |

`format` has three kinds:

```json
{ "kind": "group_knockout", "qualifiers": 4, "third_place": true }
{ "kind": "league" }
{ "kind": "placing" }
```

- `group_knockout` — knockout size `K` = levels with `entry = 'knockout'` + `qualifiers`. `K` must be
  2, 4 or 8. The live case is one seeded level plus three qualifiers (`K = 4`, semis); the ordinary
  year is zero seeded plus four (`K = 4`); `1 + 1` goes straight to the final.
- `league` — a single round robin, the table decides placements.
- `placing` — no fixtures: an admin records a finishing order (athletics, novelty events). This is
  what lets a non-head-to-head event contribute to the overall table.

A sport is the unit; there are no sub-events. "Athletics — 100m" and "Athletics — relay" are two
sport rows, which keeps every downstream calculation on one shape.

### `hod_teams`

One row per *(sport, level)*, so a level fields a different side in each sport.

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `sport_id` | `uuid` fk cascade | |
| `level` | `smallint not null` | `check (level in (100,200,300,400,500))` |
| `name` | `text` | null renders "400 Level" |
| `entry` | `text not null default 'group'` | `check (entry in ('group','knockout'))` — how a level "already qualified" |
| unique | `(sport_id, level)` | |

### `hod_players`

The squad/representatives list. Per-match lineups are out of scope.

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `team_id` | `uuid` fk cascade | |
| `full_name` | `text not null` | 1–80 chars |
| `jersey_no` | `smallint` | null or 1–99 |
| `role` | `text` | optional, e.g. "Goalkeeper" |
| `is_captain` | `boolean not null default false` | |

### `hod_matches`

| column | type | notes |
|---|---|---|
| `id` | `uuid` pk | |
| `sport_id` | `uuid` fk cascade | |
| `stage` | `text not null` | `check (stage in ('group','quarter','semi','final','third'))` |
| `slot` | `smallint not null` | position inside the stage; `unique (sport_id, stage, slot)` |
| `home_team_id`, `away_team_id` | `uuid` fk → `hod_teams` `on delete set null` | null until a knockout slot is decided |
| `starts_at` | `timestamptz` | a match is timed, unlike a senate date; the admin enters Lagos wall time and every screen renders it back in `Africa/Lagos`, never the viewer's timezone, so a student abroad reads the same kick-off as the players |
| `venue` | `text` | |
| `home_score`, `away_score` | `smallint` | null until played |
| `home_pens`, `away_pens` | `smallint` | null unless a knockout tie went to penalties |
| `status` | `text not null default 'scheduled'` | `check (status in ('scheduled','live','final'))` |
| `note` | `text` | "abandoned, replayed" etc. |
| `updated_by` | `uuid` → `auth.users` | who last saved it |
| `updated_at` | `timestamptz not null default now()` | |

Check constraints that make bad states unrepresentable:

- `status <> 'final' or (home_score is not null and away_score is not null)`
- `home_pens is null or away_pens is null or home_pens <> away_pens` — a shootout never ends level

Penalty columns exist because a drawn knockout needs a winner; inferring one from a coin toss in the
UI would put an invented result in the record.

### `hod_placements`

Only used by `placing` sports. `(sport_id, team_id, place)` with unique `(sport_id, team_id)` and
unique `(sport_id, place)`; `place` between 1 and 5. Kept separate from `hod_matches` rather than
faking a one-match sport, because a placement has no opponent, no score and no time.

### `hod_sponsors`

`edition_id`, `name`, `logo_url` (`https` only, sanitised with the same `safeImageUrl` rule), `link_url`,
`sort`. **No storage bucket**: sponsor logos are already hosted somewhere, and a bucket would add
upload UI, storage policies and cleanup for no gain over a URL.

## Format logic (`api/_lib/hodFormat.js`)

Pure. No `window`, no Supabase, no Node built-ins — `src/` imports it for generation and the desk's
progression. Tests are colocated.

Exports:

- `sanitizeSportFormat(input)` → a valid format or the default. Used by the admin form and the API
  boundary alike, so a hand-edited jsonb cannot put junk on the public page.
- `knockoutSize(teams, format)` → `K` (2, 4 or 8) or `null` when the format does not add up. The admin
  screen refuses to generate, and shows why, when it is `null`.
- `generateFixtures({ sportId, teams, format })` → match rows, in `(stage, slot)` order.
  - league: every pair once, `stage = 'group'`.
  - group_knockout: round robin over `entry = 'group'` levels; then placeholder knockout rows —
    `quarter` `K/2` rows when `K = 8`, `semi` `K/2` rows when `K = 4`, `final` when `K = 2`; seeded
    teams fill the home slots of the first knockout round in order; the `third` row is generated when
    `third_place` is true (and `K = 4`).
  - placing: no fixtures.
- `applyResults({ teams, format, matches })` → `{ standings, bracket, placements, complete }`.
  - Group standings come from `groupTable` in `hodStandings.js` — one implementation, so the public
    page and the bracket cannot disagree about who qualified.
  - Knockout participants: group qualifiers take the remaining bracket positions, ordered by the
    group table, paired highest-vs-lowest (`1 v 4`, `2 v 3` for `K = 4`); seeds keep their positions
    and are paired against qualifiers.
  - A knockout row is `decided` only when it has a score and, if level, penalties.
  - `third` takes the two semi-final losers.
  - Winner = score, then penalties (`matchWinner` from `hodStandings.js`).
- `deriveBracket({ sport, teams, matches })` → the changed knockout rows with participants filled. The
  desk calls this after every save and upserts only rows that actually changed, so it is idempotent.
  The public page uses `applyResults` and never writes.
- `sportPlacements(...)` → ordered team ids. Knockout: winner, final loser, third-match winner,
  third-match loser, then group-only levels by group position. League: the table. Placing: stored.

The exact live scenario is a test fixture: five levels, one seeded, four in a 10-match group, the top
three join the seeded level in the semis, the third-place match decides 3rd and 4th, and a drawn
final is settled on penalties.

## Standings logic (`api/_lib/hodStandings.js`)

Pure, and imported by `hodFormat.js` — never the other way round, so there is no cycle.

- `groupTable({ teams, matches })` → W/D/L, points (3/1/0), goals for/against, goal difference, and a
  deterministic order: points, goal difference, goals for, level ascending. For sports that do not
  score goals, GF/GA are simply zero and wins separate the sides.
- `matchWinner(match)` → `'home' | 'away' | null`, score first and penalties when level. A knockout
  tie with no penalties returns `null` — the bracket must not guess.
- `overallTable({ levels, sports, placementsBySport, points })` → `{ level, points, golds, silvers,
  bronzes }`, tie-broken by golds, then silvers, then level. It takes placements rather than matches,
  so it knows nothing about brackets.
- `sanitizePlacementPoints` also lives here, since only this module reads the scale.

## Public

### `/hod-games`

- `feature_flags.hod_games` off → `<Navigate to="/events" replace />`, the calendar's exact pattern.
- Header: edition name, tagline, dates, and a countdown / "Day 2 of 4" computed against
  `Africa/Lagos` — never the host clock (Vercel is UTC).
- **Live now** strip: matches `status = 'live'`, plus anything finalised in the last six hours, with
  score and venue.
- Overall points table: level, points, gold/silver/bronze counts, position.
- A card per sport: icon, status (group stage / semi-finals / final / champion), and the winning
  level once decided, linking to `/hod-games/:sport`.
- Sponsor strip. Nothing renders when there are no sponsors.
- Empty state when no edition is current: "HOD Games — coming soon", not a blank page.

### `/hod-games/:sport`

- Format summary in one line ("4 groups matches → semis → final", generated from the format).
- Group standings, if the sport has a group.
- Fixtures grouped by stage with status chips; final scores; a penalty note when it applies.
- Knockout bracket as stacked rounds (semis → final) plus a separate third-place box. No drawn
  connector graphic in v1.
- Squads, one expandable section per level, showing players, jersey numbers and the captain.
- Winner banner when the final is decided.
- **Share result** on a decided match: a 1200×630 canvas card (levels, score, stage, edition name,
  penalties if any) with download and the native share sheet where available. Client-rendered on
  purpose — the target is a WhatsApp status, and a server OG-image endpoint is out of scope.

### Data access

`src/data/hod.js`: react-query hooks for the current edition (with its sports, teams, players,
matches, placements and sponsors) and for a single sport. Refetch every 15 seconds while any match
in view is `live`, and on window focus. No realtime subscription in v1; polling is one dependency
fewer and cannot leave a stale channel behind.

## Admin

`/admin/hod-games`, six tabs. `src/lib/hodAdminTabs.js` is the tab data (the calendar precedent) and
`normalizeHodTab` resolves a bad `?tab=`. Only the default tab is eager; the other five are
`React.lazy`.

1. **Edition** — create/select, name, slug, tagline, dates, points scale, make current. Shows a
   banner when `hod_games` is off: "The public page is hidden until you switch it on in System."
2. **Sports** — name, icon from a closed list, format kind and its fields, order, delete. Delete warns
   that fixtures go with it.
3. **Squads** — per sport, one section per level: `entry` toggle, team name, players with jersey
   numbers, captain.
4. **Fixtures** — "Generate from format" (with the computed shape and count shown before it writes,
   and a confirmation), then a table grouped by stage where each row is editable: teams, kick-off,
   venue, delete. Regenerating never deletes a row that already has a result; it reports what it
   skipped.
5. **Desk** — the phone screen. Defaults to today, with a day picker for backfilling. One card per
   fixture: level names, large +/− score steppers with direct entry, penalty fields that appear only
   for a level knockout score, and **Live** / **Final** actions. Save is a compare-and-swap on
   `updated_at`:

   ```js
   .update(payload).eq('id', id).eq('updated_at', seenUpdatedAt).select()
   ```

   Zero rows means another admin saved first. The card then reloads and says "Someone else saved this
   match — refreshed." That is the price of letting any admin score, and it is better than last-write-
   wins silently overwriting a score at the venue.
6. **Sponsors** — name, logo URL, link, order.

After a save, the desk runs `deriveBracket` and upserts changed knockout rows. A **Fill bracket**
button on the Fixtures tab runs the same function, so a phone that dropped mid-save is recoverable.

## Permissions

- `select` for `anon` on all seven tables — the public page is public.
- `insert`, `update`, `delete` for `authenticated` gated by `(select public.is_admin())`, including
  `hod_matches`. **Not owner-only and not review-gated.** This is the one place the repo's review queue
  is deliberately bypassed: a score queued for owner approval is a score missing from the page during
  a live match. The review queue covers content; a match result is a record.
- The MFA restrictive-policy loop (`mfa_required_insert/update/delete`) is applied to all seven
  tables, matching `20260929150000_admin_mfa_enforcement.sql` and everything since.
- `revoke all ... from anon, authenticated` then narrowly re-grant: `select` to anon; all four to
  authenticated. `alter default privileges` only covers anon, so `authenticated` inherits `grant all`
  — including TRUNCATE, which RLS cannot stop — unless it is revoked. This is the step every table
  added since `20260929071000_least_privilege_grants.sql` repeats.
- Audit: `log_change()` after delete on editions, sports, teams, matches and sponsors. Score updates
  are not audited individually — the row already carries `updated_by` and `updated_at`, and an audit
  row per save at a live venue is noise, not a record.
- No retention/purge change: editions are the history the next exco reads.
- `scripts/backup-database.mjs` gains the seven tables, or a restore silently loses the tournament.

## Reach

- `Navbar` Community group and `Footer`: `{ to: '/hod-games', label: 'HOD Games', requires: 'hod_games' }`.
  `requires` is already resolved against flags in both files.
- `Admin.jsx` gets one tile, `category: 'Engagement'`, **not** flag-gated, so setup is reachable
  before the public page exists.
- `feature_flags` row `hod_games`, seeded **`false`**. The owner flips it in System when the edition
  is entered; the admin Edition tab shows the reminder.
- Icons: `trophy`, `groups`, `flag`, `share`, `download`, `event`, `schedule`, `check`, `close` already
  load. New sport icons go into `icon_names=` alphabetically; `iconFont.test.js` enforces it.
- Publicity is operational rather than code: the HOD Games is also an `events` row (so it reaches
  `/events` and `/calendar` through the existing mechanisms), and announcements use broadcasts and
  the follow/notification system that already exist.
- A **Share result** card uses system fonts in the browser canvas. `api/_lib/fonts.js` is
  server-only and must not be imported from `src/`.

## Failure modes

| Failure | Behaviour |
|---|---|
| Flag off | Public routes redirect to `/events`; nav and footer links absent; data still reachable only by direct URL, which renders the redirect |
| No current edition | Public page shows the coming-soon state, never a crash |
| Format does not add up | Generation is refused with the reason (`K` not 2/4/8); existing fixtures untouched |
| Two admins save the same match | Second save gets 0 rows, reloads, and says so |
| Knockout tie with no penalties | Row cannot become `final`; the bracket does not advance |
| Group incomplete | Knockout slots stay empty; "Fill bracket" explains which matches are missing |
| A level deleted with results | Match sides become null (`on delete set null`); the fixture reads "TBD" rather than disappearing |
| Sponsor logo URL not `https` | Rejected on save, same rule as every other image URL |
| `feature_flags` unreachable | `useHodFlag` fails open like `useCalendarFlag`; the page renders rather than hiding the tournament on a transient error |

## Testing

- **`api/_lib/hodFormat.test.js`**
  - Round-robin generation for 5 levels: 10 matches, every pair once, no self-match.
  - The live case: 1 seeded + 4 group, `qualifiers = 3` → `K = 4`, semis pair 1v4 and 2v3 with the
    seeded level in position 1; seeds do not appear in the group.
  - Third-place fixture generated when requested and taking the two semi losers; absent otherwise.
  - Drawn final with penalties decides the winner; drawn without penalties refuses to advance.
  - League table: points, goal difference, goals-for, stable level tie-break.
  - `placing` sport contributes placements and no fixtures.
  - Overall table sums points, counts medals, and tie-breaks by golds.
  - `sanitizeSportFormat` rejects junk kinds, `K = 3`, non-integer qualifiers.
  - `sanitizePlacementPoints` bounds keys and values.
  - `deriveBracket` is idempotent: run twice, same rows.
- **`api/_lib/hodStandings.test.js`** — group table ordering by points, goal difference, goals for and
  level; `matchWinner` returns null for a level knockout without penalties; overall table sums and
  tie-breaks; placement points are bounded.
- **`src/lib/hodAdminTabs.test.js`** — unknown tab falls back to the default; every tab id round-trips.
- **`supabase/migrations.test.js`** (extend) — the seven tables exist, the `hod_games` flag row is
  seeded false, `anon` has `select` and not `insert`, the final-score check exists, and the MFA loop
  covers every table.
- **`src/data/hod.test.js`** — the current-edition hook passes the flag-gated key; no write helper
  decides `updated_by` client-side (a source-scan assertion, like the report/`kind` test).
- `npm test`, `npm run lint`, `npm run build`.

## Files touched

| File | Change |
|---|---|
| `supabase/migrations/20261129120000_hod_games.sql` | Seven tables, RLS, grants, MFA loop, audit triggers, flag row |
| `supabase/rollbacks/20261129120000_hod_games.rollback.sql` | Drop in reverse dependency order, delete the flag |
| `api/_lib/hodFormat.js` + test | Generation, progression, sanitising, placements |
| `api/_lib/hodStandings.js` + test | Group/league tables and the overall points table |
| `src/data/hod.js` + test | Queries, hooks, flag hook |
| `src/pages/HodGames.jsx`, `src/pages/HodSport.jsx` | Public pages |
| `src/components/hod/*` | Match row, standings table, bracket, squad list, result card, sponsor strip |
| `src/pages/admin/AdminHodGames.jsx` + `src/pages/admin/hod/*` | Shell and six tab bodies |
| `src/lib/hodAdminTabs.js` + test | Tab data and normaliser |
| `src/App.jsx` | Two public routes, one admin route, lazy imports |
| `src/pages/Admin.jsx` | One tile |
| `src/components/Navbar.jsx`, `src/components/Footer.jsx` | One link each, `requires: 'hod_games'` |
| `index.html` | New sport icon names, alphabetical |
| `scripts/backup-database.mjs` | Seven tables added to the backup list |
| `docs/superpowers/specs/2026-11-29-hod-games-design.md` | This spec |

## Out of scope

- A past-editions archive page. Editions persist, so the hall of fame is a page over existing rows,
  not a migration — it is simply not built here.
- Per-match starting lineups (squads only).
- Sub-events inside a sport; each event is a sport row.
- A drawn bracket diagram with connector lines.
- Server-rendered OG images or a preview function for link unfurls.
- Sponsor impression or click analytics.
- Realtime subscriptions (polling only).
- Integration with the `change_requests` review queue.
- Registration through `forms` — team sign-up can reuse the existing forms module as content, but no
  form-to-squad bridge is built here.

## Verification limits

`npm test`, `npm run lint` and `npm run build` can be verified locally. Everything visual cannot:

- The public page's layout on a phone, the table and bracket at narrow widths, and dark mode have
  **not been seen** — they need a Supabase login and a browser.
- Live score propagation between two devices, and the desk's compare-and-swap conflict behaviour,
  need two real sessions.
- The games are partly played, so the first real test of `deriveBracket` is entering an existing
  group result and checking the semi-final slots fill correctly on live data.
