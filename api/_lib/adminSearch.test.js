import { describe, expect, it } from 'vitest'
import {
  MAX_SEARCH_TERM,
  SEARCH_SOURCES,
  cleanSearchTerm,
  mergeSearchResults,
  searchPattern,
} from './adminSearch.js'

describe('cleanSearchTerm', () => {
  it('removes the characters that change a PostgREST filter', () => {
    expect(cleanSearchTerm('  %foo_,bar(baz)*  ')).toBe('foo bar baz')
  })

  it('keeps ordinary punctuation a name or code can contain', () => {
    expect(cleanSearchTerm('MTH 101')).toBe('MTH 101')
    expect(cleanSearchTerm('NMH-A2B3')).toBe('NMH-A2B3')
  })

  it('collapses whitespace, trims and caps the length', () => {
    expect(cleanSearchTerm('  a   b \n c ')).toBe('a b c')
    expect(cleanSearchTerm('x'.repeat(200))).toHaveLength(MAX_SEARCH_TERM)
  })

  it('treats missing input as an empty string', () => {
    expect(cleanSearchTerm(undefined)).toBe('')
    expect(cleanSearchTerm(null)).toBe('')
  })
})

describe('searchPattern', () => {
  it('wraps a clean term as a substring', () => {
    expect(searchPattern('order')).toBe('%order%')
  })
})

describe('mergeSearchResults', () => {
  it('dedupes by id and keeps registry order', () => {
    const merged = mergeSearchResults([
      [{ id: 'a', title: 'A' }],
      [{ id: 'a', title: 'A again' }, { id: 'b', title: 'B' }],
    ])
    expect(merged.map((entry) => entry.id)).toEqual(['a', 'b'])
    expect(merged[0].title).toBe('A')
  })

  it('stops at the limit', () => {
    const groups = [[{ id: 'a' }, { id: 'b' }, { id: 'c' }]]
    expect(mergeSearchResults(groups, 2)).toHaveLength(2)
  })
})

describe('SEARCH_SOURCES', () => {
  it('has unique ids, a group and an icon for every source', () => {
    const ids = SEARCH_SOURCES.map((source) => source.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const source of SEARCH_SOURCES) {
      expect(source.group).toBeTruthy()
      expect(source.icon).toBeTruthy()
      expect(typeof source.run).toBe('function')
    }
  })
})
