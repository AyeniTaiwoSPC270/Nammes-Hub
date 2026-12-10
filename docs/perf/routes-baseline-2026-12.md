# Route baseline — 2026-12-10

Captured from `src/App.jsx` before the route registry landed (plan
`2026-11-09-app-route-registry.md`, PR "refactor(routes)"). **113 `<Route>` entries: 108 leaves and
5 path-less guards.** The guard order is load-bearing for `/host/:sessionId`, which is `AdminRoute`
*outside* `Layout`, and for the two nested admin guards.

`src/routes/routes.test.jsx` holds this same list as a literal and fails if the table drifts, so
this file and the test are updated together — the test is the enforcement, this file is the reading.

## Full-screen, outside `Layout`

| Path | Guard | Element |
|---|---|---|
| `maintenance` | — | `Maintenance` (own Suspense) |
| `offline` | — | `Offline` (own Suspense) |
| `play` | — | `PlayQuiz` |
| `play/low` | — | `PlayLow` |
| `play/history` | — | `PlayHistory` |
| `play/open` | — | `PlayOpen` |
| `battle`, `battle/:code` | — | `PlayBattle` in `FeatureGate battles_enabled` |
| `make` | — | `MakeQuiz` |
| `set/:code` | — | `CustomSet` |
| `practice` | — | `PracticeList` |
| `practice/:quizId` | — | `PlayPractice` |
| `host/:sessionId` | `AdminRoute` | `HostQuiz` |
| `cbt` | — | `CbtHome` in `FeatureGate cbt_enabled` |
| `cbt/make` | — | `CbtMake` in `FeatureGate cbt_enabled` |
| `cbt/:code` | — | `CbtStart` in `FeatureGate cbt_enabled` |
| `cbt/:code/exam` | — | `CbtExam` in `FeatureGate cbt_enabled` |

## Inside `Layout` — public and shop

`(index)` `Home` · `about` `About` · `excos` `Excos` · `contact` `Contact` · `privacy` `Privacy` ·
`follow` `Follow` · `quiz` `Quizzes` · `forms` `Forms` · `forms/:id` `FormDetail` · `merch` `Merch` ·
`merch/orders` `MerchOrders` · `merch/orders/:code` `MerchOrder` · `merch/:id` `MerchItem`

## Inside `Layout` — academics

`outlines` · `curriculum` · `outlines/:level` · `outlines/:level/:semester` ·
`outlines/:level/:semester/:code` · `timetable` · `timetable/:level` · `cgpa` · `resources` ·
`resources/:level` · `resources/:level/:semester`

## Inside `Layout` — community

`events` · `events/:id` · `calendar` · `hod-games` · `hod-games/vote/:matchId` ·
`hod-games/match/:matchId` · `hod-games/predict` · `hod-games/leaderboard` · `hod-games/stats` ·
`hod-games/teams` · `hod-games/players` · `hod-games/awards` · `hod-games/hall-of-fame` ·
`hod-games/unsubscribe` · `hod-games/:sport` · `news` · `news/:key` · `opportunities` · `awards`

## Inside `Layout` — auth

`login`, `signup`, `forgot-password` under `GuestRoute`; `reset-password` deliberately outside it;
`account` unguarded.

## Inside `Layout` — admin

`admin` (`Admin`) sits directly under `AdminRoute`; the other 41 screens sit under `Admin` →
`AdminRoute` → `AdminLayout`:

`admin/analytics` · `admin/home` · `admin/links` · `admin/banners` · `admin/news` ·
`admin/handbook` · `admin/opportunities` · `admin/events` · `admin/events/:id/gallery` ·
`admin/resources` · `admin/excos` · `admin/users` · `admin/messages` · `admin/system` ·
`admin/security` · `admin/reviews` · `admin/broadcasts` (in `FeatureGate broadcasts`) ·
`admin/email-templates` · `admin/outlines` · `admin/submissions` · `admin/timetables` ·
`admin/calendar` · `admin/merch` · `admin/hod-games` · `admin/holidays` · `admin/forms` ·
`admin/forms/new` · `admin/forms/:id/edit` · `admin/forms/:id/responses` · `admin/quizzes` ·
`admin/quizzes/new` · `admin/quizzes/:id/edit` · `admin/quizzes/:id/studio` ·
`admin/quizzes/games/:sessionId` · `admin/quizzes/battles` · `admin/cbt` · `admin/awards` ·
`admin/awards/new` · `admin/awards/:seasonId/edit` ·
`admin/awards/:seasonId/categories/:categoryId/curate` · `admin/awards/:seasonId/results`

## Catch-all

`*` → `NotFound`, last child of `Layout`.
