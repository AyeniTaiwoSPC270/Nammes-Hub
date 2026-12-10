# Mobile Quiz Hosting — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A host can run a full quiz battle from a phone: question display scales, big-tap answer reveal, join QR visible without scrolling, battle phone mode.

**Architecture:** `useResponsiveVariant()` hook (viewport width tiers), a `HostQuizMobile` layout branch inside the existing host page (not a separate route), `touch-target` utility (min 44 px), portrait-only hint. No new pages, no API changes.

**Tech Stack:** Tailwind v4 breakpoints, `useMediaQuery`-style hook implemented locally, existing `HostQuiz.jsx`.

**Spec:** `docs/superpowers/specs/2026-11-09-mobile-quiz-host-design.md`

**Status (2026-12-10):** the layout, touch-target and battle items are done. They are gated by Tailwind's `sm`/`md`
breakpoints rather than by a JS `usePhoneLayout()` branch — the hook already existed, but a width branch in a
projector-tuned 1,700-line page would render two different trees for no benefit, and CSS keeps the desktop layout
literally unchanged. Verified by rendering the real screens at 390×844 and 320×700 in headless Chrome (no horizontal
overflow on any of the five host screens) and by `src/pages/hostMobileLayout.test.jsx`. **Not verified on a physical
handset**, and the co-host/viewer role in the spec was not built — it needs a server-side read-only token scope.

## Global Constraints

- Desktop layout untouched — all changes gated behind width (< lg).
- No hover-only interactions on host critical path (reveal, next, end, reveal-answer).
- Keep every live-quiz control ≥ 44×44 px and text ≥ 16 px on phones.

---

## Task 1: The hook

**Files:** Create `src/lib/useMediaQuery.js` (if absent — check: `grep -rn useMediaQuery src`)

```js
export function useMediaQuery(query) { const [m, setM] = useState(() => window.matchMedia(query).matches); useEffect(() => { const mq = window.matchMedia(query); const fn = () => setM(mq.matches); mq.addEventListener('change', fn); return () => mq.removeEventListener('change', fn); }, [query]); return m; }
export const usePhoneLayout = () => useMediaQuery('(max-width: 1023px)');
```

- [x] Nothing to create: `src/lib/useMediaQuery.js` already exists and is used by `Calendar.jsx` and `Navbar.jsx`. It was
      not needed in the end — see the status note above.

## Task 2: Host page mobile branch

**Files:** Modify `src/pages/HostQuiz.jsx` (or its post-migration location)

- [x] Phone layout: the footer is the sticky thumb bar (action first, full width, `min-h-14`; safe-area bottom
      padding); the join code shrinks to six 32 px tiles so it stays on one line at 320 px; the QR is 192 px; answer
      options are one per row below `sm`; question text is `text-xl`/`text-3xl`.
- [x] Session metadata pill shrinks to one row: `Q3/12` below `sm`, the full wording from `sm` up.
- [x] Scroll allowed, bar sticky, no CTA clipped at 568 px height.

## Task 3: Battle phone mode

- [x] `PlayBattle.jsx` was already a phone-first single column (`max-w-md`, one option per row for two-option
      questions, full-width `VersusBar`), so nothing needed stacking. The one addition is a guarded
      `navigator.vibrate?.(50)` on the duel reveal.

## Task 4: Touch-target sweep

- [x] Host controls: `ControlButton` gained `min-h-11`; the sound mute button went 36 → 44 px; the top bar's wordmark
      (≈150 px) is hidden below `md` and the theme switch below `sm` on host screens only, so the game menu always fits.
- [x] 320 px spot check: `document.scrollWidth === clientWidth` on all five host screens.

## Task 5: Verify

- [x] Headless Chrome at 390×844 (iPhone 13/14) and 320×700, rendering each host screen with mock props; no horizontal
      overflow on any of the five, and the desktop 1280 px row is unchanged.
- [x] `src/pages/hostMobileLayout.test.jsx` renders Lobby and QuestionScreen and asserts the phone contract.
- [x] `npm test` / `npm run lint` / `npm run build`.
- [ ] **Still open:** a real phone on the local network (`npm run dev -- --host`) and landscape. Both need a live quiz
      session and an admin login, so they belong to the staging walk-through.

## Rollback

Phone branch is additive behind a width guard; deleting the hook usage restores prior desktop-only behavior.
