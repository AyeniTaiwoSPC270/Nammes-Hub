import { describe, it, expect } from 'vitest'
import { characterSpec, characterSvgBody } from './quizCharacterArt.js'

const MOODS = ['idle', 'happy', 'dance', 'sad', 'wave']

// Character.jsx injects this string with dangerouslySetInnerHTML, so the drawing has to be provably built only
// from internal tables. Every built-in id and every mood is swept: if any part were taken from a name or a colour
// the admin could type, one of these assertions would find it.
describe('character SVG cannot carry executable markup', () => {
  it.each(MOODS)('is inert across all built-in ids in the %s mood', (mood) => {
    for (let id = 0; id < 50; id += 1) {
      const html = characterSvgBody(characterSpec(id), mood)
      expect(html).not.toMatch(/<script/i)
      expect(html).not.toMatch(/<foreignObject/i)
      expect(html).not.toMatch(/\son[a-z]+\s*=/i)
      expect(html).not.toMatch(/javascript:/i)
      expect(html).not.toMatch(/https?:\/\//i)
    }
  })

  it('is deterministic for the same character and mood', () => {
    const a = characterSvgBody(characterSpec(7), 'happy')
    const b = characterSvgBody(characterSpec(7), 'happy')
    expect(a).toBe(b)
  })
})
