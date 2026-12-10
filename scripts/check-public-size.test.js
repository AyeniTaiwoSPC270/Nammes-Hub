import { describe, expect, it } from 'vitest'
import { evaluatePublicSize, isExempt } from './check-public-size.mjs'

const MB = 1024 * 1024

const file = (path, mb) => ({ path, size: mb * MB })

describe('the public size gate', () => {
  it('passes a folder of small assets', () => {
    const result = evaluatePublicSize([file('logo.png', 0.2), file('favicon.svg', 0.01)])

    expect(result.passed).toBe(true)
  })

  it('fails one file over the per-file limit and names it', () => {
    const result = evaluatePublicSize([file('video/intro.mp4', 40)])

    expect(result.passed).toBe(false)
    expect(result.problems.join(' ')).toContain('video/intro.mp4')
  })

  it('fails a folder that is merely too big in total', () => {
    const files = Array.from({ length: 20 }, (_, index) => file(`gallery/${index}.jpg`, 1.5))
    const result = evaluatePublicSize(files)

    expect(result.passed).toBe(false)
    expect(result.problems.join(' ')).toMatch(/budget/i)
  })

  it('exempts documents/ so the handbook PDF does not block every unrelated push', () => {
    const result = evaluatePublicSize([file('documents/NAMMES-Hub-Handbook.pdf', 9.3), file('logo.png', 0.2)])

    expect(result.passed).toBe(true)
    expect(result.exempt).toBe(1)
    expect(result.counted).toBe(1)
  })

  it('treats the exemption as a prefix, not a substring, so a file cannot slip in by name', () => {
    expect(isExempt('documents/handbook.pdf')).toBe(true)
    expect(isExempt('photos/documents/handbook.pdf')).toBe(false)
    expect(isExempt('documents-evil/big.mp4')).toBe(false)
  })

  it('counts the folder budget from the non-exempt files only', () => {
    const result = evaluatePublicSize([file('documents/handbook.pdf', 9.3), file('logo.png', 1)])

    expect(result.totalBytes).toBe(1 * MB)
  })
})
