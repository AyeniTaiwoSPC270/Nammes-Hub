import { describe, expect, it } from 'vitest'
import { DEFAULT_HOD_TAB, HOD_TABS, normalizeHodTab } from './hodAdminTabs.js'

describe('HOD Games admin tabs', () => {
  it('has eight unique tabs', () => {
    expect(HOD_TABS.map((tab) => tab.id)).toEqual([
      'edition', 'sports', 'squads', 'fixtures', 'desk', 'fans', 'sponsors', 'awards',
    ])
    expect(new Set(HOD_TABS.map((tab) => tab.id)).size).toBe(8)
  })

  it('has the default tab as a real tab', () => {
    expect(HOD_TABS.some((tab) => tab.id === DEFAULT_HOD_TAB)).toBe(true)
  })

  it('gives every tab a label and a description', () => {
    for (const tab of HOD_TABS) {
      expect(tab.label, tab.id).toBeTruthy()
      expect(tab.description, tab.id).toBeTruthy()
    }
  })

  it('round-trips every real tab', () => {
    for (const tab of HOD_TABS) expect(normalizeHodTab(tab.id)).toBe(tab.id)
  })

  it('falls back for anything that is not a tab', () => {
    for (const bad of [undefined, null, '', 'nope', 'Desk', 'desk ', ' desk', 0, false, {}, ['desk']]) {
      expect(normalizeHodTab(bad), String(bad)).toBe(DEFAULT_HOD_TAB)
    }
  })
})
