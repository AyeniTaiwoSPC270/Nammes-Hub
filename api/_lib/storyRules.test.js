import { describe, expect, it } from 'vitest'
import {
  awardWinners,
  cleanLinks,
  cleanQa,
  filterArchive,
  sanitizeSpotlight,
  spotlightFromSubmission,
  spotlightProblem,
  submissionProblem,
  sanitizeSubmission,
  uniqueSlug,
  slugify,
} from './storyRules.js'

describe('story rules', () => {
  it('builds readable, unique slugs', () => {
    expect(slugify('Adé Ọmọ: Winner!')).toBe('ade-omo-winner')
    expect(slugify('***')).toBe('story')
    expect(uniqueSlug('Ada', ['ada', 'ada-2'])).toBe('ada-3')
  })

  it('keeps only https links', () => {
    expect(cleanLinks({ linkedin: 'https://linkedin.com/in/a', x: 'javascript:alert(1)', website: 'http://a.com' })).toEqual({
      linkedin: 'https://linkedin.com/in/a',
    })
  })

  it('drops half-filled questions', () => {
    expect(cleanQa([{ q: 'Why?', a: '' }, { q: 'How?', a: 'Work.' }])).toEqual([{ q: 'How?', a: 'Work.' }])
  })

  it('settles an unknown kind and says what is missing', () => {
    const row = sanitizeSpotlight({ kind: 'wizard', name: ' Ada ' })
    expect(row.kind).toBe('student')
    expect(row.name).toBe('Ada')
    expect(spotlightProblem(row)).toBe('Add a headline.')
  })

  it('needs a real message on a submission, and turns it into a draft', () => {
    expect(submissionProblem(sanitizeSubmission({ name: 'Ada', message: 'good' }))).toMatch(/30 characters/)
    expect(spotlightFromSubmission({ name: 'Ada', message: 'A long story', kind: 'alumni' })).toMatchObject({
      story: 'A long story',
      kind: 'alumni',
    })
  })

  it('names every tied winner and no winner for an unvoted category', () => {
    const categories = [{ id: 'c1', title: 'Best' }, { id: 'c2', title: 'Quiet' }]
    const nominees = [{ id: 'a', name: 'Ada' }, { id: 'b', name: 'Bo' }]
    const tally = [
      { category_id: 'c1', nominee_id: 'a', votes: 3 },
      { category_id: 'c1', nominee_id: 'b', votes: 3 },
    ]
    expect(awardWinners(categories, nominees, tally).map((w) => w.name)).toEqual(['Ada', 'Bo'])
  })

  it('filters the archive by kind, year and text', () => {
    const rows = [
      { kind: 'alumni', name: 'Ada', headline: 'Engineer', published_at: '2025-03-01T00:00:00Z' },
      { kind: 'student', name: 'Bo', headline: 'Founder', published_at: '2026-03-01T00:00:00Z' },
    ]
    expect(filterArchive(rows, { year: '2025' })).toHaveLength(1)
    expect(filterArchive(rows, { kind: 'student', query: 'found' })[0].name).toBe('Bo')
  })
})
