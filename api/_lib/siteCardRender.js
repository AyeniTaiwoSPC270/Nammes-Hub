import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { drawAddress, drawBackdrop, drawBrand, MARGIN, ORANGE, SOFT_WHITE, WHITE } from './ogDesign.js'
import { OG_CARD_HEIGHT, OG_CARD_WIDTH } from './ogPages.js'

// The site-level Open Graph card: one 1200x630 picture per top-level route, drawn by scripts/build-og-cards.mjs
// and served as a static JPEG out of public/og/.
//
// Server-only, like newsCardRender.js and merchCardRender.js beside it: it pulls the canvas binding and the
// font files, so nothing in src/ may import it. It is deliberately *not* a Vercel handler either — api/system.js
// is already at the function budget, and a card that never changes is a file a crawler can cache, not an
// invocation that has to cold-start on every WhatsApp fetch.
//
const COLUMN = OG_CARD_WIDTH - MARGIN * 2
// Beside artwork the words stop short of it.
const ART_COLUMN = 470
const ART_TITLE_MAX = 84

const TITLE_SIZES = [112, 96, 84, 72, 64]
const TITLE_MAX_LINES = 2
const ONE_LINE_MIN = 84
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

/** One line if a large size allows it, else the largest size that fits two, so a title never clips. */
export function fitTitle(ctx, text, maxWidth, maxLines = TITLE_MAX_LINES, maxSize = TITLE_SIZES[0]) {
  const sizes = TITLE_SIZES.filter((size) => size <= maxSize)
  for (const size of sizes.filter((s) => s >= ONE_LINE_MIN)) {
    ctx.font = `bold ${size}px "Public Sans Bold"`
    if (ctx.measureText(String(text ?? '')).width <= maxWidth) return { size, lines: [String(text ?? '')] }
  }
  for (const size of sizes) {
    ctx.font = `bold ${size}px "Public Sans Bold"`
    const lines = wrapLines(ctx, text, maxWidth, Infinity)
    // A single long word is one line however wide it is, so the line count alone does not prove a fit.
    const fits = lines.every((line) => ctx.measureText(line).width <= maxWidth)
    if (fits && lines.length <= maxLines) return { size, lines }
  }
  const size = TITLE_SIZES[TITLE_SIZES.length - 1]
  ctx.font = `bold ${size}px "Public Sans Bold"`
  return { size, lines: wrapLines(ctx, text, maxWidth, maxLines) }
}

/**
 * Draw the card and return a JPEG buffer. A photograph as a PNG is several times the size WhatsApp will
 * reliably show a preview for.
 *
 * `markBuffer` is the gear mark and `photoBuffer` this route's own picture, both read by the caller; either
 * may be null and the card is still complete.
 */
export async function renderSiteCard({ title, subtitle, eyebrow, markBuffer = null, photoBuffer = null, art = false } = {}) {
  ensureFonts()
  const canvas = createCanvas(OG_CARD_WIDTH, OG_CARD_HEIGHT)
  const ctx = canvas.getContext('2d')

  await drawBackdrop(ctx, OG_CARD_WIDTH, OG_CARD_HEIGHT, photoBuffer, { shaded: !art })
  await drawBrand(ctx, markBuffer)

  // The title block is stacked up from the address, so one line and two lines share the same foot.
  const { size, lines } = fitTitle(ctx, title, art ? ART_COLUMN : COLUMN, TITLE_MAX_LINES, art ? ART_TITLE_MAX : undefined)
  const lineHeight = Math.round(size * 1.08)
  ctx.font = `${SUBTITLE_SIZE}px "Public Sans"`
  const subtitleLines = subtitle ? wrapLines(ctx, subtitle, art ? ART_COLUMN : 900, 3) : []
  const subtitleTop = OG_CARD_HEIGHT - 118 - subtitleLines.length * 42
  const titleTop = subtitleTop - 18 - lines.length * lineHeight

  if (eyebrow) {
    ctx.fillStyle = ORANGE
    ctx.font = 'bold 26px "Public Sans Bold"'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(String(eyebrow).toUpperCase(), MARGIN, titleTop - 18)
  }

  ctx.fillStyle = WHITE
  ctx.font = `bold ${size}px "Public Sans Bold"`
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN - 4, titleTop + index * lineHeight)
  })

  ctx.fillStyle = SOFT_WHITE
  ctx.font = `${SUBTITLE_SIZE}px "Public Sans"`
  subtitleLines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, subtitleTop + index * 42)
  })

  drawAddress(ctx, OG_CARD_HEIGHT)

  return canvas.toBuffer('image/jpeg', 86)
}
