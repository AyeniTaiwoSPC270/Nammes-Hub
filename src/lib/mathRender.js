// The one set of KaTeX options the app renders with, so a caller cannot quietly turn trust back on.
//
// trust:false disables \href, \url, \htmlClass, \htmlId and \htmlStyle -- the commands that can smuggle a URL
// or an attribute into the output. strict:'warn' logs odd-but-legal TeX instead of throwing, and
// throwOnError:false renders a parse error inline rather than crashing the page. See
// docs/security/html-surfaces.md.
export const KATEX_OPTIONS = { throwOnError: false, trust: false, strict: 'warn', output: 'html' }

// Defence in depth: a question string long enough to be a payload is not maths. The cap is far above any real
// formula and keeps the renderer's work bounded.
export const MATH_MAX_SOURCE = 2000

export const clampMathSource = (source) => String(source ?? '').slice(0, MATH_MAX_SOURCE)
