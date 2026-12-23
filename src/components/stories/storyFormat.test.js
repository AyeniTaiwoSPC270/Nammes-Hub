import { describe, expect, it } from 'vitest'
import { spotlightHeadline } from './storyFormat'

describe('spotlightHeadline', () => {
  it('uses the first name of a student or alumnus, skipping a title', () => {
    expect(spotlightHeadline({ kind: 'student', name: 'Ruqayat Alhassan' })).toBe('It’s all about Ruqayat!')
    expect(spotlightHeadline({ kind: 'alumni', name: 'Engr. Ada Obi' })).toBe('It’s all about Ada!')
  })

  it("uses the admin's own title over the default, for any kind", () => {
    expect(spotlightHeadline({ kind: 'student', name: 'Ada Obi', page_title: ' Meet Ada ' })).toBe('Meet Ada')
    expect(spotlightHeadline({ kind: 'team', name: 'Corrosion Team', page_title: 'The rust hunters' })).toBe('The rust hunters')
    expect(spotlightHeadline({ kind: 'student', name: 'Ada Obi', page_title: '   ' })).toBe('It’s all about Ada!')
  })

  it('keeps the whole name of a team or a member of staff', () => {
    expect(spotlightHeadline({ kind: 'team', name: 'Corrosion Team' })).toBe('Corrosion Team')
    expect(spotlightHeadline({ kind: 'staff', name: 'Dr. Bello' })).toBe('Dr. Bello')
  })
})
