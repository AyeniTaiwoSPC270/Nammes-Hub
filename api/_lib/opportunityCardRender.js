import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { wrapTitle } from './newsCardRender.js'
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

const MARGIN = 72
const TITLE_SIZE = 56
const META_SIZE = 28
const BRAND = '#ea580c'
const INK = '#ffffff'
const META_INK = 'rgba(255, 255, 255, 0.86)'

const SCRIM_TOP = 'rgba(9, 12, 22, 0.92)'
const SCRIM_BOTTOM = 'rgba(9, 12, 22, 0.58)'

const FALLBACK_TOP = '#111827'
const FALLBACK_BOTTOM = '#9a3412'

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

  const gradient = ctx.createLinearGradient(0, 0, OG_WIDTH, OG_HEIGHT)
  gradient.addColorStop(0, FALLBACK_TOP)
  gradient.addColorStop(1, FALLBACK_BOTTOM)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT)

  if (imageBuffer) {
    try {
      const flyer = await loadImage(imageBuffer)
      // Cover, not contain: a portrait flyer letterboxed onto a landscape card leaves bands of the
      // gradient on both sides, which reads as a rendering fault rather than a design. The title is
      // printed over it, so the flyer's own words are not the only way to identify the listing.
      const scale = Math.max(OG_WIDTH / flyer.width, OG_HEIGHT / flyer.height)
      const width = flyer.width * scale
      const height = flyer.height * scale
      ctx.drawImage(flyer, (OG_WIDTH - width) / 2, (OG_HEIGHT - height) / 2, width, height)
    } catch {
      // Truncated or unreadable upload: keep the gradient already drawn.
    }
  }

  const scrim = ctx.createLinearGradient(0, 0, 0, OG_HEIGHT)
  scrim.addColorStop(0, SCRIM_TOP)
  scrim.addColorStop(1, SCRIM_BOTTOM)
  ctx.fillStyle = scrim
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT)

  let markHeight = 64
  if (logoBuffer) {
    try {
      const logo = await loadImage(logoBuffer)
      const markWidth = (logo.width / logo.height) * markHeight
      ctx.drawImage(logo, MARGIN, MARGIN, markWidth, markHeight)
    } catch {
      drawWordmark(ctx)
    }
  } else {
    drawWordmark(ctx)
  }

  // Meta line first, anchored to the bottom, then the title stacked above it. Anchoring from the
  // bottom means one line and three lines both sit on the same baseline.
  const metaY = OG_HEIGHT - MARGIN - META_SIZE
  ctx.fillStyle = META_INK
  ctx.font = `500 ${META_SIZE}px "Public Sans"`
  ctx.textBaseline = 'top'
  const meta = opportunityCardMeta({ org, type, deadline })
  if (meta) ctx.fillText(fitLine(ctx, meta, OG_WIDTH - MARGIN * 2), MARGIN, metaY)

  const lineHeight = TITLE_SIZE + 12
  ctx.fillStyle = INK
  ctx.font = `bold ${TITLE_SIZE}px "Public Sans"`
  const lines = wrapTitle(ctx, title, OG_WIDTH - MARGIN * 2)
  const titleTop = metaY - 28 - lines.length * lineHeight
  lines.forEach((line, index) => {
    ctx.fillText(line, MARGIN, titleTop + index * lineHeight)
  })

  // The accent rule sits above the title block and is the one piece of colour that says "Hub card"
  // even when the flyer behind it is monochrome.
  ctx.fillStyle = BRAND
  ctx.fillRect(MARGIN, titleTop - 30, 96, 8)

  return canvas.toBuffer('image/png')
}

function drawWordmark(ctx) {
  ctx.fillStyle = INK
  ctx.font = 'bold 34px "Public Sans"'
  ctx.textBaseline = 'top'
  ctx.fillText('NAMMES HUB', MARGIN, MARGIN + 14)
}
