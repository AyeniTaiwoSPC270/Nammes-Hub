import { describe, expect, it } from 'vitest'
import { assignVariant, stableHash } from './abAssignment'

describe('assignVariant', () => {
  it('is stable for one person and one flag', () => {
    const first = assignVariant('user-1', 'new-outlines-layout')
    for (let attempt = 0; attempt < 20; attempt += 1) {
      expect(assignVariant('user-1', 'new-outlines-layout')).toBe(first)
    }
  })

  it('is independent per flag', () => {
    // The same person lands in both buckets across enough flags; a hash that ignored the flag would
    // put every user in one coherent group and make the two experiments one.
    const variants = new Set(
      Array.from({ length: 20 }, (_, index) => assignVariant('user-1', `experiment-${index}`)),
    )
    expect(variants).toEqual(new Set(['control', 'treatment']))
  })

  it('splits a population roughly in half', () => {
    const users = Array.from({ length: 400 }, (_, index) => `user-${index}`)
    const treatment = users.filter((id) => assignVariant(id, 'layout') === 'treatment').length
    expect(treatment).toBeGreaterThan(150)
    expect(treatment).toBeLessThan(250)
  })

  it('gives an anonymous visitor the control', () => {
    expect(assignVariant(null, 'layout')).toBe('control')
    expect(assignVariant('', 'layout')).toBe('control')
  })

  it('hashes deterministically for the test suite itself', () => {
    expect(stableHash('abc')).toBe(stableHash('abc'))
    expect(stableHash('abc')).not.toBe(stableHash('abd'))
  })
})
