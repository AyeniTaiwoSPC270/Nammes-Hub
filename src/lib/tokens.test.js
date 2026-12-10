import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The contrast gate for the design tokens. It reads `src/index.css` rather than a copy of the palette, so a colour that
// changes there cannot pass here by accident.
//
// These are token pairs, not rendered pixels: the pair list below is the set of foreground-on-background combinations
// the product actually uses for text and icons. A pair that is not listed is not asserted — this is a gate on the
// palette, not a claim that every screen is legible.
const CSS = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

export function parseTokens(css, block) {
  const start = css.indexOf(block)
  if (start === -1) throw new Error(`token block not found: ${block}`)
  const end = css.indexOf('\n}', start)
  const body = css.slice(start, end === -1 ? undefined : end)
  const tokens = {}
  for (const [, name, value] of body.matchAll(/--color-([\w-]+):\s*([^;]+);/g)) tokens[name] = value.trim()
  return tokens
}

const hexToRgb = (hex) => {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  return [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16))
}

// WCAG 2.1 relative luminance.
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(foreground, background) {
  const a = luminance(foreground)
  const b = luminance(background)
  const [light, dark] = a > b ? [a, b] : [b, a]
  return (light + 0.05) / (dark + 0.05)
}

const WHITE = '#ffffff'

const LIGHT_PAIRS = [
  ['ink-900', 'surface', 4.5],
  ['ink', 'surface', 4.5],
  ['ink-muted', 'surface', 4.5],
  ['ink-muted', 'surface-low', 4.5],
  ['brand', 'surface', 4.5],
  ['brand-orange', 'surface', 4.5],
  ['danger', 'surface', 4.5],
  ['success', 'surface', 4.5],
  ['warning', 'surface', 4.5],
]

const DARK_PAIRS = [
  ['ink-900', 'surface', 4.5],
  ['ink', 'surface', 4.5],
  ['ink-muted', 'surface', 4.5],
  ['ink-muted', 'surface-low', 4.5],
  ['brand', 'surface', 4.5],
  ['brand-orange', 'surface', 4.5],
]

const light = parseTokens(CSS, '@theme {')
const dark = { ...light, ...parseTokens(CSS, '.dark {') }

describe('the token palette is legible', () => {
  it.each(LIGHT_PAIRS)('%s on %s is at least %s:1 in light mode', (fg, bg, minimum) => {
    const ratio = contrastRatio(light[fg], light[bg])
    expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum)
  })

  it.each(DARK_PAIRS)('%s on %s is at least %s:1 in dark mode', (fg, bg, minimum) => {
    const ratio = contrastRatio(dark[fg], dark[bg])
    expect(ratio, `${fg} on ${bg} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum)
  })

  it('keeps white legible on the solid fills used for buttons and badges', () => {
    expect(contrastRatio(WHITE, light['green-900'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(WHITE, light['orange-600'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(WHITE, light.danger)).toBeGreaterThanOrEqual(4.5)
  })

  it('moves a token in dark mode rather than reusing a light value that would be unreadable', () => {
    // The three tokens that carry text on a page surface are defined twice on purpose. If this fails, the `.dark` block
    // lost one of them and the light value is being painted on a dark surface.
    for (const token of ['ink-900', 'ink', 'ink-muted', 'brand', 'brand-orange', 'surface']) {
      expect(dark[token], `${token} has no dark override`).not.toBe(light[token])
    }
  })
})
