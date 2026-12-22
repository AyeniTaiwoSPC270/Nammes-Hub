import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { OG_WIDTH, OG_HEIGHT, wrapTitle } from './newsCardRender.js'
import { drawAddress, drawBackdrop, drawBrand, MARGIN, ORANGE, WHITE } from './ogDesign.js'

// Re-exported so the handler reads its card geometry from the module that draws it, rather than
// reaching into the news renderer for two numbers that only matter here.
export { OG_WIDTH, OG_HEIGHT }

// The 1200x630 card a merch item shares as. Server-only, like the news and quiz cards: a Vercel
// function cannot draw through React, and the picture WhatsApp shows has to be the same picture on
// every fetch.
//
// Geometry and the line wrapper come from newsCardRender rather than a second copy — an Open Graph
// card is one shape, and two wrappers would eventually disagree about where an ellipsis goes.
//
// The name is admin-authored, so it is drawn, never measured for markup: there is no escaping to get
// wrong here, which is why the card can take a title containing quotes or angle brackets at all.
//
// Spec: docs/superpowers/specs/2026-12-05-merch-share-card-design.md

const NAME_SIZE = 62
const PRICE_SIZE = 46

/**
 * Draw the card and return a PNG buffer.
 *
 * `price` is already formatted ("₦12,000") and `imageBuffer`/`logoBuffer` are already fetched, so
 * this module does no I/O beyond drawing. Either buffer may be null: no photo becomes the Hub
 * gradient, no logo becomes the wordmark in text. A share must never depend on a photograph.
 *
 * Deliberately absent: stock counts and "N left". The card is cached for a day, and a number that
 * was true when it was drawn is a lie by lunchtime.
 */
export async function renderMerchCard({ name, price, imageBuffer = null, logoBuffer = null } = {}) {
  ensureFonts()
  const canvas = createCanvas(OG_WIDTH, OG_HEIGHT)
  const ctx = canvas.getContext('2d')

  await drawBackdrop(ctx, OG_WIDTH, OG_HEIGHT, imageBuffer, { rightShade: 0.62 })
  await drawBrand(ctx, logoBuffer)

  const priceY = OG_HEIGHT - 164
  const lineHeight = NAME_SIZE + 12
  ctx.font = `bold ${NAME_SIZE}px "Public Sans Bold"`
  const lines = wrapTitle(ctx, name, OG_WIDTH - MARGIN * 2, 2)
  const titleTop = priceY - 14 - lines.length * lineHeight

  ctx.fillStyle = ORANGE
  ctx.font = 'bold 26px "Public Sans Bold"'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('MERCH', MARGIN, titleTop - 18)

  ctx.fillStyle = WHITE
  ctx.font = `bold ${NAME_SIZE}px "Public Sans Bold"`
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleTop + index * lineHeight)
  })

  // The price is the thing a shared card is really telling someone.
  ctx.font = `bold ${PRICE_SIZE}px "Public Sans Bold"`
  ctx.fillText(String(price ?? ''), MARGIN, priceY)

  drawAddress(ctx, OG_HEIGHT)

  return canvas.toBuffer('image/png')
}
