import { describe, expect, it } from 'vitest'
import { BLOG_TABS, SPOTLIGHT_TABS, normalizeStoryTab } from './adminStoryTabs'

describe('story admin tabs', () => {
  it('falls back to the first tab for an unknown value', () => {
    expect(normalizeStoryTab(SPOTLIGHT_TABS, 'nope')).toBe('profiles')
    expect(normalizeStoryTab(BLOG_TABS, null)).toBe('posts')
    expect(normalizeStoryTab(BLOG_TABS, 'writers')).toBe('writers')
  })
})
