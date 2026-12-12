import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { OG_CARD_HEIGHT, OG_CARD_WIDTH } from './ogPages.js'

// The site-level Open Graph card: one 1200x630 picture per top-level route, drawn by scripts/build-og-cards.mjs
// and served as a static PNG out of public/og/.
//
// Server-only, like newsCardRender.js and merchCardRender.js beside it: it pulls the canvas binding and the
// font files, so nothing in src/ may import it. It is deliberately *not* a Vercel handler either — api/system.js
// is already at the function budget, and a card that never changes is a file a crawler can cache, not an
// invocation that has to cold-start on every WhatsApp fetch.
//
// Every colour here is already in the mark (public/nammes-hub-mark.svg): the ink green, the cream plate and the
// brass keyline. The orange is --color-brand-orange, the one accent the site uses for text on a page surface.

const MARGIN = 76
const MARK_HEIGHT = 92
const COLUMN = OG_CARD_WIDTH - MARGIN * 2

const INK_TOP = '#0b241d'
const INK_BOTTOM = '#17422f'
const CREAM = '#f4efe4'
const MUTED = '#a9c2b5'
const ORANGE = '#ea580c'
const BRASS = '#cfb06e'

const TITLE_SIZES = [78, 70, 62, 54]
const TITLE_MAX_LINES = 2
const SUBTITLE_SIZE = 30

/** Greedy word wrap. Same shape as the news card's, without the ellipsis: a title here is authored copy. */
export function wrapLines(ctx, text, maxWidth, maxLines = TITLE_MAX_LINES) {
  const words = String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const lines = []
  let line = ''

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate
      continue
    }
    if (line) lines.push(line)
    line = word
    if (lines.length === maxLines) return lines
  }
  if (line && lines.length < maxLines) lines.push(line)
  return lines
}

/** The largest title size that still fits in two lines, so a long title shrinks instead of clipping. */
export function fitTitle(ctx, text, maxWidth, maxLines = TITLE_MAX_LINES) {
  for (const size of TITLE_SIZES) {
    ctx.font = `bold ${size}px "Playfair Display"`
    const lines = wrapLines(ctx, text, maxWidth, Infinity)
    if (lines.length <= maxLines) return { size, lines }
  }
  const size = TITLE_SIZES[TITLE_SIZES.length - 1]
  ctx.font = `bold ${size}px "Playfair Display"`
  return { size, lines: wrapLines(ctx, text, maxWidth, maxLines) }
}

/**
 * Draw the card and return a PNG buffer.
 *
 * `markBuffer` is public/nammes-hub-mark.svg, read by the caller; when it is null or unreadable the card
 * falls back to the wordmark alone rather than shipping a picture with a blank corner.
 */
export async function renderSiteCard({ title, subtitle, eyebrow, markBuffer = null } = {}) {
  ensureFonts()
  const canvas = createCanvas(OG_CARD_WIDTH, OG_CARD_HEIGHT)
  const ctx = canvas.getContext('2d')

  const field = ctx.createLinearGradient(0, 0, 0, OG_CARD_HEIGHT)
  field.addColorStop(0, INK_TOP)
  field.addColorStop(1, INK_BOTTOM)
  ctx.fillStyle = field
  ctx.fillRect(0, 0, OG_CARD_WIDTH, OG_CARD_HEIGHT)

  // A brass ring off the right edge: depth without a second picture, and the same keyline colour the plate
  // in the mark is outlined with.
  ctx.strokeStyle = BRASS
  ctx.globalAlpha = 0.14
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(OG_CARD_WIDTH - 40, 250, 250, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(OG_CARD_WIDTH - 40, 250, 320, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1

  // Mark, top left. It is square and full-bleed, so the height is the size.
  let wordmarkX = MARGIN
  if (markBuffer) {
    try {
      const mark = await loadImage(markBuffer)
      const width = (mark.width / mark.height) * MARK_HEIGHT
      ctx.drawImage(mark, MARGIN, MARGIN - 6, width, MARK_HEIGHT)
      wordmarkX = MARGIN + width + 26
    } catch {
      wordmarkX = MARGIN
    }
  }

  ctx.fillStyle = CREAM
  ctx.font = 'bold 30px "Public Sans Bold"'
  ctx.textBaseline = 'middle'
  ctx.fillText('NAMMES HUB', wordmarkX, MARGIN - 6 + MARK_HEIGHT / 2)

  if (eyebrow) {
    ctx.fillStyle = ORANGE
    ctx.font = 'bold 24px "Public Sans Bold"'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(String(eyebrow).toUpperCase(), MARGIN, 308)
  }

  const { size, lines } = fitTitle(ctx, title, COLUMN)
  ctx.fillStyle = CREAM
  ctx.font = `bold ${size}px "Playfair Display"`
  ctx.textBaseline = 'top'
  const titleTop = 336
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleTop + index * Math.round(size * 1.14))
  })

  if (subtitle) {
    ctx.fillStyle = MUTED
    ctx.font = `${SUBTITLE_SIZE}px "Public Sans"`
    ctx.textBaseline = 'top'
    const subtitleTop = titleTop + lines.length * Math.round(size * 1.14) + 22
    wrapLines(ctx, subtitle, 860).forEach((line, index) => {
      ctx.fillText(line, MARGIN, subtitleTop + index * 42)
    })
  }

  // Footer: one brass hairline, then where this goes and who it belongs to.
  ctx.strokeStyle = BRASS
  ctx.globalAlpha = 0.4
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(MARGIN, 548)
  ctx.lineTo(OG_CARD_WIDTH - MARGIN, 548)
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.font = '22px "Public Sans"'
  ctx.fillStyle = MUTED
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('nammeshub.com.ng', MARGIN, 586)
  ctx.textAlign = 'right'
  ctx.fillText('University of Lagos', OG_CARD_WIDTH - MARGIN, 586)
  ctx.textAlign = 'left'

  return canvas.toBuffer('image/png')
}
