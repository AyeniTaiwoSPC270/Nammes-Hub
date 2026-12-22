import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { drawAddress, drawBackdrop, drawBrand, MARGIN, ORANGE, WHITE } from './ogDesign.js'

// The 1200x630 Open Graph card for a news article. Server-only, like quizCardRender and
// awardCardRender: a Vercel function cannot draw through React, and the picture a WhatsApp
// thumbnail shows has to be the same picture on every fetch.
//
// Spec: docs/superpowers/specs/2026-10-31-news-slugs-share-preview-design.md
//
// The buffers are fetched by the caller rather than in here, so this module does no I/O beyond
// drawing: a test hands it an empty Buffer and gets a card back.

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630

const TITLE_SIZE = 60
const MAX_TITLE_LINES = 3

/** Break text into at most `maxLines` lines that fit `maxWidth`, with an ellipsis when it is cut. */
export function wrapTitle(ctx, text, maxWidth, maxLines = MAX_TITLE_LINES) {
  const words = String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const lines = []
  let line = ''
  let overflowed = false

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate
      continue
    }
    if (line) lines.push(line)
    line = word
    if (lines.length >= maxLines) {
      overflowed = true
      break
    }
    if (ctx.measureText(line).width > maxWidth) {
      // A single word longer than the whole column: hard-break it rather than overflow the card.
      let chunk = ''
      for (const char of word) {
        if (ctx.measureText(chunk + char).width > maxWidth) {
          lines.push(chunk)
          chunk = char
          if (lines.length >= maxLines) {
            overflowed = true
            break
          }
        } else {
          chunk += char
        }
      }
      line = chunk
    }
    if (overflowed) break
  }

  if (overflowed) {
    // Re-measure rather than assume the ellipsis is no wider than the character it replaces: in
    // Public Sans it is not, and a line one pixel over the column is a line that clips.
    let last = lines[maxLines - 1] ?? ''
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[maxLines - 1] = `${last}…`
    return lines.slice(0, maxLines)
  }
  if (line) lines.push(line)
  return lines.slice(0, maxLines)
}

/**
 * Draw the card and return a PNG buffer.
 *
 * `imageBuffer` is the article's own photo (already fetched by the caller) and `logoBuffer` the
 * Hub mark; either may be null, and the card must still be worth pasting into a chat -- a missing
 * photo becomes the Hub gradient, a missing logo becomes the wordmark in text.
 */
export async function renderNewsCard({ title, imageBuffer = null, logoBuffer = null, eyebrow = 'NEWS' } = {}) {
  ensureFonts()
  const canvas = createCanvas(OG_WIDTH, OG_HEIGHT)
  const ctx = canvas.getContext('2d')

  await drawBackdrop(ctx, OG_WIDTH, OG_HEIGHT, imageBuffer, { rightShade: 0.62 })
  await drawBrand(ctx, logoBuffer)

  ctx.font = `bold ${TITLE_SIZE}px "Public Sans Bold"`
  const lines = wrapTitle(ctx, title, OG_WIDTH - MARGIN * 2)
  const lineHeight = TITLE_SIZE + 12
  const titleTop = OG_HEIGHT - 116 - lines.length * lineHeight

  ctx.fillStyle = ORANGE
  ctx.font = 'bold 26px "Public Sans Bold"'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(eyebrow, MARGIN, titleTop - 18)

  ctx.fillStyle = WHITE
  ctx.font = `bold ${TITLE_SIZE}px "Public Sans Bold"`
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleTop + index * lineHeight)
  })

  drawAddress(ctx, OG_HEIGHT)

  return canvas.toBuffer('image/png')
}
