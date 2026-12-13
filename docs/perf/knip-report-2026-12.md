# Knip dead-code report — 2026-12

**Plan:** `docs/superpowers/plans/2026-11-09-e2e-and-dead-code.md`, Task 3. **Tool:** `knip` 6.x, config in `knip.json`.
Run it with `npx knip` (re-run quarterly; see ADMIN.md). Entries are `src/main.jsx`, every `api/**` handler, `scripts/**`, `e2e/**` and every `*.test.*` file, so an export that only a test imports counts as used.

## Result

| Category | Found | Action |
|---|---|---|
| Unused files | 4 | Remove 3, keep 1 (`ui/Modal.jsx`, intentionally unconsumed) |
| Unused exports, never used in their own file | 27 | Remove 21, keep 6 (deliberate re-exports) |
| Unused exports, still used inside their own file | 150 | Leave: only the `export` keyword is surplus |
| Unused devDependencies | 1 (`depcheck`) | Removed: it was installed only to cross-check; knip covers dependencies |
| Unlisted binaries | 1 (`psql`) | False positive: a system tool the backup script shells out to |
| depcheck cross-check | `tailwindcss` "unused", `virtual:pwa-register` "missing" | Both false positives: Tailwind loads through `@tailwindcss/vite` and a CSS `@import`; `virtual:pwa-register` is a Vite virtual module |

## Unused files

| File | Verdict | Why |
|---|---|---|
| `src/components/PagePlaceholder.jsx` | Remove | One commit (July), no importer, no string reference |
| `src/features/admin/components/BroadcastImageUploadField.jsx` | Remove | The broadcasts page does not use it; orphaned since the September broadcast rework |
| `src/lib/illustrations.js` | Remove, with `src/assets/illustrations/` (14 PNGs, 4.7 MB) | The module is the only reference to those images; nothing imports the module |
| `src/components/ui/Modal.jsx` | **Keep** | `docs/design/DEPRECATED.md` records it as new and deliberately unconsumed: existing dialogs use `useDialogFocus` directly |

## Unused exports never used in their own file (27)

| Export | Location | Verdict |
|---|---|---|
| `useCompleteOnboardingMutation` | `src/data/profiles.js:60` | Remove |
| `avatarInfo` | `src/data/quiz.js:31` | Keep: re-export that is part of the module's deliberate public surface |
| `normalizeAvatarId` | `src/data/quiz.js:31` | Keep: re-export that is part of the module's deliberate public surface |
| `randomAvatarId` | `src/data/quiz.js:31` | Keep: re-export that is part of the module's deliberate public surface |
| `TAG_MAX_LENGTH` | `src/data/quiz.js:86` | Keep: re-export that is part of the module's deliberate public surface |
| `fetchQuizSessions` | `src/data/quiz.js:571` | Remove |
| `rangeKey` | `src/lib/analytics.js:31` | Remove |
| `matchScoreLine` | `src/lib/hodView.js:167` | Remove |
| `matchKickoffLine` | `src/lib/hodView.js:176` | Remove |
| `VIDEO_KINDS` | `src/lib/newsVideo.js:7` | Remove |
| `MIN_TEAM_COUNT` | `src/data/quizTeams.js:33` | Keep: re-export that is part of the module's deliberate public surface |
| `MAX_TEAM_COUNT` | `src/data/quizTeams.js:33` | Keep: re-export that is part of the module's deliberate public surface |
| `useAllAdminsQuery` | `src/data/admins.js:24` | Remove |
| `formatKickoffTime` | `src/lib/hodTime.js:44` | Remove |
| `formatLongDay` | `src/lib/hodTime.js:107` | Remove |
| `isToday` | `src/lib/hodTime.js:115` | Remove |
| `ScoreCell` | `src/components/hod/HodPrimitives.jsx:80` | Remove |
| `joinUrl` | `src/lib/shareCard.js:46` | Remove |
| `shareJoinUrl` | `src/lib/shareCard.js:53` | Remove |
| `shareResultsUrl` | `src/lib/shareCard.js:57` | Remove |
| `useSaveCalendarEntryMutation` | `src/data/calendar.js:189` | Remove |
| `useDeleteCalendarEntryMutation` | `src/data/calendar.js:197` | Remove |
| `useFanMutation` | `src/data/hodFan.js:361` | Remove |
| `useFeedbackFlag` | `src/data/feedback.js:27` | Remove |
| `sendBroadcast` | `src/data/broadcasts.js:17` | Remove |
| `eventTitle` | `src/lib/hodEvents.js:30` | Remove |
| `AdminEmpty` | `src/features/admin/pages/hod/HodAdminPanels.jsx:64` | Remove |

## Exports still used inside their own file (150)

Mostly the data layer's pattern of exporting `fetchX` next to the `useXQuery` hook that calls it, plus constants shared inside one module. Nothing outside the file imports them, so dropping `export` would be safe, but it touches 64 files for no behavior change. Left on purpose; revisit if the data layer is ever restructured.

| File | Count |
|---|---|
| `src/data/hod.js` | 19 |
| `src/data/merch.js` | 11 |
| `src/data/calendar.js` | 8 |
| `src/data/holidays.js` | 7 |
| `src/data/awardSeasons.js` | 4 |
| `src/lib/hodResultCard.js` | 4 |
| `src/data/adminInbox.js` | 4 |
| `src/data/awardVotes.js` | 3 |
| `src/data/outlineSubmissions.js` | 3 |
| `src/data/profiles.js` | 3 |
| `src/data/quiz.js` | 3 |
| `src/lib/analytics.js` | 3 |
| `src/lib/followHub.js` | 3 |
| `src/lib/hodView.js` | 3 |
| `src/features/quiz/lib/quizImage.js` | 3 |
| `src/data/systemLogs.js` | 3 |
| `src/data/hodComments.js` | 3 |
| `src/components/content/ContentCards.jsx` | 2 |
| `src/data/awardNominations.js` | 2 |
| `src/data/quizCsv.js` | 2 |
| `src/data/changeRequests.js` | 2 |
| `src/data/contentLooks.js` | 2 |
| `src/data/quizQuestions.js` | 2 |
| `src/data/formResponses.js` | 2 |
| `src/data/forms.js` | 2 |
| `src/data/users.js` | 2 |
| `src/lib/appUpdate.js` | 2 |
| `src/lib/cgpa.js` | 2 |
| `src/data/quizTeams.js` | 2 |
| `src/data/funnel.js` | 2 |
| `src/data/hodFan.js` | 2 |
| `src/data/hodPhotos.js` | 2 |
| `src/data/notificationPrefs.js` | 2 |
| `src/data/events.js` | 1 |
| `src/lib/formTheme.js` | 1 |
| `src/data/news.js` | 1 |
| `src/data/opportunities.js` | 1 |
| `src/data/outlines.js` | 1 |
| `src/data/resources.js` | 1 |
| `src/data/siteContent.js` | 1 |
| `src/features/quiz/lib/quizAudioStore.js` | 1 |
| `src/lib/newsVideo.js` | 1 |
| `src/data/admins.js` | 1 |
| `src/features/admin/components/analytics/AnalyticsCharts.jsx` | 1 |
| `src/data/analytics.js` | 1 |
| `src/features/quiz/components/BracketParts.jsx` | 1 |
| `src/features/quiz/components/BotPanel.jsx` | 1 |
| `src/lib/hodTime.js` | 1 |
| `src/data/timetables.js` | 1 |
| `src/lib/shareCard.js` | 1 |
| `src/components/SocialIcons.jsx` | 1 |
| `src/features/quiz/lib/quizSurface.js` | 1 |
| `src/data/pageBanners.js` | 1 |
| `src/data/eventPhotos.js` | 1 |
| `src/features/calendar/components/CalendarSubscribe.jsx` | 1 |
| `src/data/awardNominees.js` | 1 |
| `src/data/hodStats.js` | 1 |
| `src/lib/handbookEditor.js` | 1 |
| `src/data/contactMessages.js` | 1 |
| `src/data/feedback.js` | 1 |
| `src/data/broadcasts.js` | 1 |
| `src/data/emailTemplates.js` | 1 |
| `src/data/publicSearch.js` | 1 |
| `src/lib/hodEvents.js` | 1 |

## What knip could not see

- `supabase/migrations.test.js` and a few other tests read source files **by path**. Those paths are not imports, so knip cannot follow them; any file such a test reads is checked by hand before removal.
- Names that appear in `docs/` only (plans and specs) are history, not usage.
- The six re-exports kept above are the one place knip and the code disagree on intent.
