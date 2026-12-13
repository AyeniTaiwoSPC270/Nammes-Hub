import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

// No DOM in this suite (node environment, as QuestionCard.test.jsx notes), so the provider's behaviour
// is held by scanning the wiring that only a merge could break: the overlay must write the vars, strip
// the last theme's keys before the next, re-apply on a light/dark toggle, and sit INSIDE ThemeProvider.
// What the overlay looks like on a real page still needs a browser — see the spec's §4.

const source = (file) => readFileSync(file, 'utf8')

describe('HolidayThemeProvider wiring', () => {
  const provider = source('src/lib/HolidayThemeProvider.jsx')

  it('paints with the pure holidayThemeVars and removes last time\'s keys first', () => {
    expect(provider).toContain('holidayThemeVars(active, theme)')
    const strip = provider.indexOf('removeProperty')
    const write = provider.indexOf('setProperty')
    expect(strip).toBeGreaterThan(-1)
    expect(write).toBeGreaterThan(-1)
    // Stripping runs before writing, or a theme that omits `brand` leaves yesterday's festive red standing.
    expect(strip).toBeLessThan(write)
  })

  it('re-applies when the reader toggles light/dark (the effect depends on the mode)', () => {
    expect(provider).toMatch(/useEffect\(\(\) => \{[\s\S]*holidayThemeVars\(active, theme\)[\s\S]*\}, \[active, theme\]\)/)
  })

  it('mounts inside ThemeProvider in main.jsx — it needs the light/dark mode to re-paint', () => {
    const main = source('src/main.jsx')
    const themeOpen = main.indexOf('<ThemeProvider>')
    const holidayOpen = main.indexOf('<HolidayThemeProvider>')
    const holidayClose = main.indexOf('</HolidayThemeProvider>')
    const themeClose = main.indexOf('</ThemeProvider>')
    expect(themeOpen).toBeGreaterThan(-1)
    expect(holidayOpen).toBeGreaterThan(themeOpen)
    expect(holidayClose).toBeGreaterThan(holidayOpen)
    expect(holidayClose).toBeLessThan(themeClose)
  })
})

describe('decor placement', () => {
  it('the banner renders under the navbar on public pages and inside the admin shell', () => {
    const layout = source('src/components/Layout.jsx')
    expect(layout).toContain('<HolidayBanner />')
    // Directly after the navbar, not before it and not at the foot of the page.
    expect(layout.indexOf('<Navbar />')).toBeLessThan(layout.indexOf('<HolidayBanner />'))
    expect(layout.indexOf('<HolidayBanner />')).toBeLessThan(layout.indexOf('<main'))
    expect(source('src/features/admin/components/AdminLayout.jsx')).toContain('<HolidayBanner />')
  })

  it('decor never renders on the quiz surfaces — they own their own look system', () => {
    const decor = source('src/components/site/HolidayDecor.jsx')
    // The list itself lives in src/features/quiz/lib/quizSurface.js so HolidayBackground's exclusion cannot drift
    // from it; what decor owes is the call.
    const surface = source('src/features/quiz/lib/quizSurface.js')
    for (const prefix of ['/host', '/play', '/battle', '/practice']) {
      expect(surface, `quizSurface has no prefix for ${prefix}`).toContain(`'${prefix}'`)
    }
    expect(decor).toContain('isQuizPath(pathname)')
  })

  it('Home draws the band through the shared bucket helper', () => {
    const home = source('src/pages/Home.jsx')
    expect(home).toContain('holidayImageUrl')
    expect(home).toContain('holiday?.imagery?.band')
  })

  it('the navbar logo swap falls back to the site\'s own mark', () => {
    const navbar = source('src/components/Navbar.jsx')
    expect(navbar).toContain("holidayLogoUrl ?? '/nammes-hub-mark.svg'")
  })
})

describe('kill switch wiring', () => {
  it('the admin tile is gated by the holidays flag, and the hook fails open', () => {
    const admin = source('src/features/admin/pages/Admin.jsx')
    // The tile list moved to adminSections.js so the dashboard and the Ctrl/Cmd+K search read the
    // same source. The flag field still lives on the tile, and the filter still honours it.
    const sections = source('src/features/admin/lib/adminSections.js')
    expect(sections).toContain("flag: 'holidays'")
    expect(admin).toContain('useHolidayFlag()')
    // The filter has to honour the flag field, not just carry it. It reads a keyed map now that a
    // second flag ('analytics') gates a second tile; holidays must still be the entry it consults.
    expect(sections).toContain('(!section.flag || flags[section.flag] !== false)')
    expect(admin).toContain('holidays: holidaysEnabled')

    const data = source('src/data/holidays.js')
    expect(data).toContain("queryKey: ['feature_flags', 'holidays']")
    // Fails open like useCalendarFlag: an unreachable flag table must not hide the screen, since the
    // RPC already refuses to paint anything when the row is missing.
    expect(data).toContain('if (error) return true')
  })

  it('the RPC — the painting half — checks the flag itself', () => {
    const sql = source('supabase/migrations/20261020120000_holiday_themes.sql')
    expect(sql).toContain("from public.feature_flags where key = 'holidays'")
  })
})

describe('page background wiring', () => {
  const bg = source('src/components/site/HolidayBackground.jsx')

  it('both shells mount the layer, and Layout drops its bg-paper only while one is live', () => {
    expect(source('src/components/Layout.jsx')).toContain('<HolidayBackground />')
    expect(source('src/features/admin/components/AdminLayout.jsx')).toContain('<HolidayBackground />')
    // The wrapper's bg-paper is what would hide the layer on public pages, so the swap has to be
    // driven by the same hook the layer renders from — a hard-coded bg-paper makes the picture
    // invisible, and dropping it unconditionally makes every non-holiday day colourless.
    expect(source('src/components/Layout.jsx')).toContain("${holidayBg ? '' : ' bg-paper'}")
  })

  it('never renders on the quiz screens — the same quiz-surface list HolidayDecor uses', () => {
    // One list, not two: a prefix added to the decor exclusion and forgotten here would put a
    // festive page under a live game, exactly the bug the decor rule exists to prevent. The rule is
    // enforced through the hook the shells also read — a shell drops bg-paper only when the layer
    // will actually render.
    const hook = source('src/lib/useHolidayPageBackground.js')
    expect(hook).toContain("from '../features/quiz/lib/quizSurface'")
    expect(hook).toContain('isQuizPath(pathname)')
    expect(bg).toContain('useHolidayPageBackground()')
    expect(source('src/components/Layout.jsx')).toContain('useHolidayPageBackground')
  })

  it('the wash flips with the reader\'s mode — one picture serves both', () => {
    expect(bg).toContain('useTheme()')
    expect(bg).toMatch(/light: 'rgba\(255, 255, 255,/)
    expect(bg).toMatch(/dark: 'rgba\(10, 10, 10,/)
  })

  it('with no picture it paints the palette gradient, and the option defaults off', () => {
    expect(bg).toContain('linear-gradient(160deg, var(--color-surface-low), var(--color-paper))')
    // The toggle is a real boolean in the sanitizer, so a junk row can never switch it on.
    expect(source('api/_lib/holidayTheme.js')).toContain('enabled: b.enabled === true')
  })

  it('the studio offers the toggle and a background upload slot', () => {
    const admin = source('src/features/admin/pages/AdminHolidays.jsx')
    expect(admin).toContain('kind="background"')
    expect(admin).toContain('Use as page background')
    // The saved column must be one the studio actually writes, or the toggle saves nowhere.
    expect(source('src/data/holidays.js')).toContain("'background'")
  })
})

describe('studio save hygiene', () => {
  const admin = source('src/features/admin/pages/AdminHolidays.jsx')
  // Everything that must happen in the right order lives inside handleSave; slicing keeps the
  // assertions about that order honest instead of matching some other function's text.
  const saveBody = admin.slice(admin.indexOf('async function handleSave'), admin.indexOf('function handleDelete'))
  const slotBody = admin.slice(admin.indexOf('function ImageSlot'), admin.indexOf('export default function AdminHolidays'))

  it('the id is settled and validated BEFORE the look sync can write a junk row', () => {
    const validate = saveBody.indexOf('isThemeId(id)')
    const sync = saveBody.indexOf('syncHolidayQuizLook')
    expect(validate).toBeGreaterThan(-1)
    expect(sync).toBeGreaterThan(-1)
    expect(validate).toBeLessThan(sync)
    // One id feeds both writes, or the look id and the row id can disagree.
    expect(saveBody).toContain('syncHolidayQuizLook({ ...draft, id, quiz })')
    expect(saveBody).not.toContain('id: draft.id || slugify')
  })

  it('a replaced picture is deleted only AFTER the save lands, and never by the slot itself', () => {
    // The slot uploads and reports; it must not delete, or a failed save keeps a row pointing at a
    // file that is already gone.
    expect(slotBody).not.toContain('removeHolidayFiles')
    const flush = saveBody.indexOf('flushReplaced()')
    const write = saveBody.indexOf('saveMutation.mutateAsync')
    expect(flush).toBeGreaterThan(-1)
    expect(flush).toBeGreaterThan(write)
    // Abandoning the edit (another theme, or a new one) keeps every old file, because the saved row
    // still points at them.
    expect(admin).toContain('abandonEdit()')
  })

  it('a theme that carries a quiz backdrop picture reopens as a picture backdrop', () => {
    expect(admin).toContain("quiz: t.quiz.image ? { ...t.quiz, design: { ...t.quiz.design, pattern: 'image' } } : t.quiz")
  })
})

describe('quiz studio wiring', () => {
  it('SavedLooks copies a holiday look\'s picture into the quiz BEFORE sanitising it', () => {
    const saved = source('src/features/quiz/components/admin/quizStudio/SavedLooks.jsx')
    const copy = saved.indexOf('applyHolidayLook')
    const sanitise = saved.indexOf('sanitizeTheme(look.design, { quizId })')
    expect(copy).toBeGreaterThan(-1)
    // The copy must be the branch taken first: sanitizeTheme drops a foreign path on purpose, so an
    // order that sanitised first would lose the picture every time.
    expect(copy).toBeLessThan(sanitise)
  })

  it('AdminHolidays syncs the quiz look before the theme save records its id', () => {
    const admin = source('src/features/admin/pages/AdminHolidays.jsx')
    const sync = admin.indexOf('syncHolidayQuizLook')
    const save = admin.indexOf('saveMutation.mutateAsync')
    expect(sync).toBeGreaterThan(-1)
    // Two writes, look first, so a theme row can never name a look that was never written.
    expect(sync).toBeLessThan(save)
  })
})
