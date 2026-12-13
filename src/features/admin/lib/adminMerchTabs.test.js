import { describe, expect, it } from 'vitest'
import { MERCH_TABS, DEFAULT_MERCH_TAB, normalizeMerchTab } from './adminMerchTabs.js'

describe('merch admin tabs', () => {
  it('has two distinct tabs and a default that exists', () => {
    expect(MERCH_TABS.map((tab) => tab.id)).toEqual(['items', 'orders'])
    expect(MERCH_TABS.some((tab) => tab.id === DEFAULT_MERCH_TAB)).toBe(true)
  })

  it('falls back to Items for anything else in the URL', () => {
    expect(normalizeMerchTab('orders')).toBe('orders')
    expect(normalizeMerchTab('nonsense')).toBe(DEFAULT_MERCH_TAB)
    expect(normalizeMerchTab(null)).toBe(DEFAULT_MERCH_TAB)
    // Exact, like the calendar: ?tab=Orders should not half-match and highlight nothing.
    expect(normalizeMerchTab('Orders')).toBe(DEFAULT_MERCH_TAB)
  })
})
