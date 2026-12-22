import { describe, expect, it } from 'vitest'
import { routeTemplate } from './vitalsRoutes.js'

describe('routeTemplate', () => {
  it('leaves a static route alone', () => {
    expect(routeTemplate('/outlines')).toBe('/outlines')
    expect(routeTemplate('/admin/calendar')).toBe('/admin/calendar')
  })

  it('replaces a uuid, because a share link names a person', () => {
    expect(routeTemplate('/m/3f2c1b4a-9d8e-4f7a-b6c5-d4e3f2a1b0c9')).toBe('/m/:id')
  })

  it('replaces a numeric id', () => {
    expect(routeTemplate('/news/42')).toBe('/news/:n')
  })

  it('replaces a merch order code, the one identifier written as a word', () => {
    expect(routeTemplate('/merch/orders/NMH-A7K2')).toBe('/merch/orders/:code')
  })

  it('drops a query string and a hash, which is where a token would hide', () => {
    expect(routeTemplate('/outlines?matric=12345#top')).toBe('/outlines')
  })

  it('normalises a trailing slash and a double slash', () => {
    expect(routeTemplate('/cbt/')).toBe('/cbt')
    expect(routeTemplate('//cbt//12')).toBe('/cbt/:n')
  })

  it('answers the root for something that is not a path at all', () => {
    expect(routeTemplate(undefined)).toBe('/')
    expect(routeTemplate('outlines')).toBe('/')
  })
})

describe('routeTemplate for story pages', () => {
  it('never sends a profile slug, and leaves the fixed pages alone', () => {
    expect(routeTemplate('/spotlight/ada-obi')).toBe('/spotlight/:slug')
    expect(routeTemplate('/blog/exam-week')).toBe('/blog/:slug')
    expect(routeTemplate('/spotlight/nominate')).toBe('/spotlight/nominate')
    expect(routeTemplate('/blog/write')).toBe('/blog/write')
  })
})
