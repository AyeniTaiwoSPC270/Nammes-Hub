import { describe, expect, it } from 'vitest'
import { ADMIN_SECTIONS, visibleAdminSections } from './adminSections'
import { buildAdminDestinations, normaliseSearchText, searchDestinations } from './adminSearchIndex'

describe('buildAdminDestinations', () => {
  it('includes every visible section and its tabs', () => {
    const destinations = buildAdminDestinations(ADMIN_SECTIONS)
    const paths = destinations.map((entry) => entry.href)

    expect(paths).toContain('/admin/merch')
    expect(paths).toContain('/admin/merch?tab=orders')
    expect(paths).toContain('/admin/calendar?tab=design')
    expect(paths).toContain('/admin/hod-games?tab=fixtures')
    expect(paths).toContain('/admin/news?tab=content')
  })

  it('does not offer a tab whose screen is hidden', () => {
    // A non-owner never sees Holiday Themes; its path and any tab under it must be absent too.
    const sections = visibleAdminSections({ isOwner: false, flags: { holidays: true } })
    const destinations = buildAdminDestinations(sections)
    expect(destinations.some((entry) => entry.href.startsWith('/admin/holidays'))).toBe(false)
    expect(destinations.some((entry) => entry.href === '/admin/analytics')).toBe(true)
  })

  it('drops every tab of a screen hidden by a kill switch', () => {
    const sections = visibleAdminSections({ isOwner: true, flags: { holidays: false, analytics: false } })
    const destinations = buildAdminDestinations(sections)
    expect(destinations.some((entry) => entry.href === '/admin/analytics')).toBe(false)
    expect(destinations.some((entry) => entry.href.startsWith('/admin/holidays'))).toBe(false)
  })
})

describe('searchDestinations', () => {
  const destinations = buildAdminDestinations(ADMIN_SECTIONS)

  it('returns nothing for an empty query', () => {
    expect(searchDestinations(destinations, '   ')).toEqual([])
  })

  it('finds a tab by its own label', () => {
    const results = searchDestinations(destinations, 'orders')
    expect(results[0].href).toBe('/admin/merch?tab=orders')
  })

  it('finds the merch screens from a word in their description', () => {
    const results = searchDestinations(destinations, 'receipts')
    expect(results.some((entry) => entry.href.startsWith('/admin/merch'))).toBe(true)
  })

  it('finds a screen by a word only its keywords carry', () => {
    const results = searchDestinations(destinations, 'matric')
    expect(results.some((entry) => entry.href === '/admin/users')).toBe(true)
  })

  it('ranks a title beginning with the query above one that merely contains it', () => {
    const results = searchDestinations(destinations, 'news')
    expect(results[0].href).toBe('/admin/news')
  })

  it('matches accented and plain text the same way', () => {
    expect(normaliseSearchText('Café')).toBe('cafe')
    expect(searchDestinations(destinations, 'preorder').length).toBeGreaterThan(0)
  })

  it('respects the limit', () => {
    expect(searchDestinations(destinations, 'a', 3)).toHaveLength(3)
  })
})
