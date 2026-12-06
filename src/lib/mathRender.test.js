import { describe, it, expect } from 'vitest'
import katex from 'katex'
import { KATEX_OPTIONS, clampMathSource, MATH_MAX_SOURCE } from './mathRender.js'

const render = (source) => katex.renderToString(clampMathSource(source), KATEX_OPTIONS)

// The maths surface is a dangerouslySetInnerHTML, so the test proves the options -- not the caller -- decide
// what can appear in the output. Every hostile string here is one a community-submitted question could carry.
describe('KaTeX rendering is inert', () => {
  it.each([
    String.raw`\href{javascript:alert(1)}{y}`,
    String.raw`\url{javascript:alert(1)}`,
    String.raw`\htmlClass{evil}{x}`,
    String.raw`\htmlId{evil}{x}`,
    String.raw`\htmlStyle{color:red}{x}`,
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
  ])('renders %s without executable markup', (source) => {
    const html = render(source)
    expect(html).not.toMatch(/href="javascript:/i)
    expect(html).not.toMatch(/<img/i)
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
    expect(html).not.toMatch(/class="evil"/)
  })

  it('still renders ordinary maths', () => {
    const html = render(String.raw`\frac{1}{2}`)
    expect(html).toContain('katex')
    expect(html).not.toContain('katex-error')
  })

  it('clamps the source before it reaches the renderer', () => {
    expect(MATH_MAX_SOURCE).toBe(2000)
    expect(clampMathSource('x'.repeat(5000))).toHaveLength(MATH_MAX_SOURCE)
    expect(clampMathSource(undefined)).toBe('')
  })
})
