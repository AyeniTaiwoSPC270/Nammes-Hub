import { describe, expect, it } from 'vitest'
import { PRESET_SLUGS } from '../../api/_lib/hodPresets.js'
import { SPORT_LAYOUT, SPORT_SECTIONS, sportHasSection, sportLayout, sportSections } from './sportLayout'

describe('sport layouts', () => {
  it('gives every preset its own layout', () => {
    for (const slug of PRESET_SLUGS) {
      expect(SPORT_LAYOUT[slug], `${slug} has no layout`).toBeTruthy()
    }
    // Ten sports that share a layout are ten sports that look the same, which is the bug this map fixes.
    expect(new Set(Object.values(SPORT_LAYOUT)).size).toBe(PRESET_SLUGS.length)
  })

  it('falls back to football rather than a page with no sections', () => {
    expect(sportLayout({ preset: 'nonsense' })).toBe('matchday')
    expect(sportLayout(null)).toBe('matchday')
    expect(sportLayout('chess')).toBe('boards')
  })

  it('gives every layout at least one section of its own', () => {
    for (const layout of Object.values(SPORT_LAYOUT)) {
      const sections = SPORT_SECTIONS[layout]
      expect(sections?.length, `${layout} has no sections`).toBeGreaterThan(0)
      // Two layouts may share the table and the fixture list; the identity has to be a section of its own.
      expect(sections[0]).not.toBe('table')
    }
  })

  it('omits the sections a sport does not have', () => {
    // eFootball is knockout, so a league table would be empty on every render.
    expect(sportHasSection('efootball', 'table')).toBe(false)
    expect(sportHasSection('efootball', 'bracket')).toBe(true)
    // Athletics has no head-to-head matches at all.
    expect(sportSections('athletics')).toEqual(['eventsheet'])
    expect(sportHasSection('football', 'table')).toBe(true)
  })
})
