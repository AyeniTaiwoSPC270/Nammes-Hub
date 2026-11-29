import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PRESETS } from '../../api/_lib/hodPresets.js'
import { HOD_SPORT_ICONS, isHodSportIcon } from './hodSportIcons.js'

// An icon the subset font was not asked to load renders as its own name in text, and the public sport
// page has no fallback. The picker is closed for that reason; this holds the list against the real
// `icon_names=` in index.html rather than a copy of it.
const html = readFileSync('index.html', 'utf8')
const listed = new Set(
  (html.match(/icon_names=([^&"]+)/)?.[1] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean),
)

describe('HOD sport icon picker', () => {
  it('loads every icon it offers', () => {
    expect(listed.size).toBeGreaterThan(0)
    for (const icon of HOD_SPORT_ICONS) {
      expect(listed.has(icon), `${icon} is offered but not in icon_names`).toBe(true)
    }
  })

  it('keeps the list sorted, because icon_names is sorted', () => {
    expect([...HOD_SPORT_ICONS].sort()).toEqual(HOD_SPORT_ICONS)
  })

  it('loads the icon every preset starts a new sport on', () => {
    for (const preset of Object.values(PRESETS)) {
      expect(listed.has(preset.icon), `${preset.slug} starts on an unloaded icon ${preset.icon}`).toBe(true)
    }
  })

  it('rejects an icon outside the list', () => {
    expect(isHodSportIcon('sports_soccer')).toBe(true)
    expect(isHodSportIcon('rocket_launch')).toBe(false)
  })
})
