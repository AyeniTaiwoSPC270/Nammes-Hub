import { describe, expect, it } from 'vitest'
import { shouldDeferReload } from './swUpdate'

describe('shouldDeferReload', () => {
  it('holds the prompt on every route where a reload loses a game', () => {
    for (const path of ['/play', '/play/low', '/play/history', '/play/open', '/host/abc', '/cbt', '/cbt/ABC123/exam']) {
      expect(shouldDeferReload(path), path).toBe(true)
    }
  })

  it('lets the rest of the site update', () => {
    for (const path of ['/', '/news', '/admin/quizzes', '/past-times', '/practice', '/offline']) {
      expect(shouldDeferReload(path), path).toBe(false)
    }
  })

  it('does not treat a path that merely starts with the same letters as a live route', () => {
    // `/playground` and `/cbt-report` are not live games; a prefix test without the separator would
    // hold the prompt forever on a page that has nothing to lose.
    expect(shouldDeferReload('/playground')).toBe(false)
    expect(shouldDeferReload('/cbt-report')).toBe(false)
  })

  it('tolerates a missing path', () => {
    expect(shouldDeferReload(undefined)).toBe(false)
  })
})
