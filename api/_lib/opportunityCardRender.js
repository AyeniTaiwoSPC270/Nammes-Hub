import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { wrapTitle } from './newsCardRender.js'
import { drawAddress, drawBackdrop, drawBrand, MARGIN, ORANGE, SOFT_WHITE, WHITE } from './ogDesign.js'
import { formatDeadline } from './opportunityDeadline.js'

// The 1200x630 Open Graph card for an opportunity listing. Server-only, like newsCardRender --
// a Vercel function cannot draw through React, and a WhatsApp thumbnail has to be the same picture
// on every fetch.
//
// It borrows newsCardRender's title wrapper rather than writing a second one: the two cards break a
// long admin-authored title identically, and two wrappers is how they would start to disagree.
//
// The buffers are fetched by the caller, so this module does no I/O beyond drawing.

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630

const TITLE_SIZE = 56
const META_SIZE = 28

/** "Shell Nigeria · Internship · Closes 31 December 2026", with the parts the admin left out dropped. */
export function opportunityCardMeta({ org, type, deadline } = {}) {
  const closes = formatDeadline(deadline)
  return [org, type, closes ? `Closes ${closes}` : '']
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join(' · ')
}

/** Shrink a single-line string to the column, with an ellipsis, rather than letting it run off the card. */
function fitLine(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let line = text
  while (line.length > 1 && ctx.measureText(`${line}…`).width > maxWidth) line = line.slice(0, -1)
  return `${line.trimEnd()}…`
}

/**
 * Draw the card and return a PNG buffer.
 *
 * `imageBuffer` is the listing's flyer (already fetched by the caller) and `logoBuffer` the Hub
 * mark; either may be null. A missing flyer becomes the Hub gradient, a missing logo the wordmark in
 * text, and an unreadable upload falls back to the gradient already drawn beneath it.
 */
export async function renderOpportunityCard({
  title,
  org,
  type,
  deadline,
  imageBuffer = null,
  logoBuffer = null,
} = {}) {
  ensureFonts()
  const canvas = createCanvas(OG_WIDTH, OG_HEIGHT)
  const ctx = canvas.getContext('2d')

  await drawBackdrop(ctx, OG_WIDTH, OG_HEIGHT, imageBuffer, { rightShade: 0.62 })
  await drawBrand(ctx, logoBuffer)

  // Meta line first, anchored above the address, then the title stacked over it. Anchoring from the
  // bottom means one line and three lines both sit on the same baseline.
  const meta = opportunityCardMeta({ org, type, deadline })
  const metaY = OG_HEIGHT - 150
  ctx.fillStyle = SOFT_WHITE
  ctx.font = `${META_SIZE}px "Public Sans"`
  ctx.textBaseline = 'top'
  if (meta) ctx.fillText(fitLine(ctx, meta, OG_WIDTH - MARGIN * 2), MARGIN, metaY)

  const lineHeight = TITLE_SIZE + 12
  ctx.font = `bold ${TITLE_SIZE}px "Public Sans Bold"`
  const lines = wrapTitle(ctx, title, OG_WIDTH - MARGIN * 2)
  const titleTop = metaY - 16 - lines.length * lineHeight

  ctx.fillStyle = ORANGE
  ctx.font = 'bold 26px "Public Sans Bold"'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('OPPORTUNITY', MARGIN, titleTop - 18)

  ctx.fillStyle = WHITE
  ctx.font = `bold ${TITLE_SIZE}px "Public Sans Bold"`
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleTop + index * lineHeight)
  })

  drawAddress(ctx, OG_HEIGHT)

  return canvas.toBuffer('image/png')
}
