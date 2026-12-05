import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { OG_WIDTH, OG_HEIGHT, wrapTitle } from './newsCardRender.js'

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

const MARGIN = 72
const NAME_SIZE = 62
const PRICE_SIZE = 46
const BRAND = '#ea580c'
const INK = '#ffffff'

// Solid enough that white text is legible over any photograph an admin has uploaded, including a
// bright one. Two stops rather than a flat fill so the card keeps some depth.
const SCRIM_TOP = 'rgba(9, 12, 22, 0.92)'
const SCRIM_BOTTOM = 'rgba(9, 12, 22, 0.55)'

const FALLBACK_TOP = '#111827'
const FALLBACK_BOTTOM = '#9a3412'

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

  const gradient = ctx.createLinearGradient(0, 0, OG_WIDTH, OG_HEIGHT)
  gradient.addColorStop(0, FALLBACK_TOP)
  gradient.addColorStop(1, FALLBACK_BOTTOM)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT)

  if (imageBuffer) {
    try {
      const photo = await loadImage(imageBuffer)
      // Cover, not contain: a portrait upload letterboxed beside bands of the gradient reads as a
      // rendering fault rather than a design.
      const scale = Math.max(OG_WIDTH / photo.width, OG_HEIGHT / photo.height)
      const width = photo.width * scale
      const height = photo.height * scale
      ctx.drawImage(photo, (OG_WIDTH - width) / 2, (OG_HEIGHT - height) / 2, width, height)
    } catch {
      // A truncated or unreadable upload keeps the gradient already drawn beneath it.
    }
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, OG_HEIGHT)
  scrim.addColorStop(0, SCRIM_TOP)
  scrim.addColorStop(1, SCRIM_BOTTOM)
  ctx.fillStyle = scrim
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT)

  // Brand mark, top left: the logo when it loads, the wordmark when it does not.
  if (logoBuffer) {
    try {
      const logo = await loadImage(logoBuffer)
      const markHeight = 64
      const markWidth = (logo.width / logo.height) * markHeight
      ctx.drawImage(logo, MARGIN, MARGIN, markWidth, markHeight)
    } catch {
      drawWordmark(ctx)
    }
  } else {
    drawWordmark(ctx)
  }

  const ruleY = OG_HEIGHT - MARGIN - 236
  ctx.fillStyle = BRAND
  ctx.fillRect(MARGIN, ruleY, 96, 8)

  ctx.fillStyle = INK
  ctx.font = `bold ${NAME_SIZE}px "Public Sans"`
  ctx.textBaseline = 'top'
  const lines = wrapTitle(ctx, name, OG_WIDTH - MARGIN * 2, 2)
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, ruleY + 28 + index * (NAME_SIZE + 12))
  })

  // The price is the one coloured line: it is the thing a shared card is really telling someone.
  ctx.fillStyle = BRAND
  ctx.font = `bold ${PRICE_SIZE}px "Public Sans"`
  ctx.fillText(String(price ?? ''), MARGIN, OG_HEIGHT - MARGIN - 46)

  return canvas.toBuffer('image/png')
}

function drawWordmark(ctx) {
  ctx.fillStyle = INK
  ctx.font = 'bold 34px "Public Sans"'
  ctx.textBaseline = 'top'
  ctx.fillText('NAMMES HUB', MARGIN, MARGIN + 14)
}
