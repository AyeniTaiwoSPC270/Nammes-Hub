// What every link-preview card shares: a photograph under the home hero's green, the mark and name top left,
// and the site's address at the foot. The site, news, opportunity and merch renderers all draw from here so a
// link pasted into a chat looks like the same family whichever of them drew it.
//
// Server-only, like the renderers that import it.

import { loadImage } from '@napi-rs/canvas'

export const MARGIN = 80
export const GREEN = '#0b2417' // --color-green-900
export const ORANGE = '#ff5a1f' // --color-orange-500
export const WHITE = '#ffffff'
export const SOFT_WHITE = 'rgba(255, 255, 255, 0.86)'

const MARK_SIZE = 76

/**
 * Flat green, then the photograph if there is one, then the shade over it.
 *
 * `rightShade` is raised for uploaded flyers, whose own lettering would otherwise fight the title.
 *
 * `focusY` chooses which part of a tall photo survives the crop to 1200x630: 0 keeps the top, 1 the bottom.
 * A missing or unreadable photo leaves the flat green, which is still a finished card.
 */
export async function drawBackdrop(ctx, width, height, photoBuffer, { focusY = 0.3, rightShade = 0.4, shaded = true } = {}) {
  ctx.fillStyle = GREEN
  ctx.fillRect(0, 0, width, height)
  if (!photoBuffer) return

  try {
    const photo = await loadImage(photoBuffer)
    const scale = Math.max(width / photo.width, height / photo.height)
    const drawnWidth = photo.width * scale
    const drawnHeight = photo.height * scale
    ctx.drawImage(photo, (width - drawnWidth) / 2, (height - drawnHeight) * focusY, drawnWidth, drawnHeight)
  } catch {
    return
  }
  if (!shaded) return

  // Heavy where the words are, light on the right so one card's photo can be told from the next one's.
  const shade = ctx.createLinearGradient(0, 0, width, 0)
  shade.addColorStop(0, 'rgba(11, 36, 23, 0.94)')
  shade.addColorStop(0.55, 'rgba(11, 36, 23, 0.80)')
  shade.addColorStop(1, `rgba(11, 36, 23, ${rightShade})`)
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)
}

/** The mark and the name. Without a readable mark the name moves to the margin rather than leaving a gap. */
export async function drawBrand(ctx, markBuffer) {
  let textX = MARGIN
  if (markBuffer) {
    try {
      const mark = await loadImage(markBuffer)
      const width = (mark.width / mark.height) * MARK_SIZE
      ctx.drawImage(mark, MARGIN, 60, width, MARK_SIZE)
      textX = MARGIN + width + 20
    } catch {
      textX = MARGIN
    }
  }
  ctx.fillStyle = WHITE
  ctx.font = 'bold 32px "Public Sans Bold"'
  ctx.textBaseline = 'middle'
  ctx.fillText('NAMMES HUB', textX, 60 + MARK_SIZE / 2)
}

export function drawAddress(ctx, height) {
  ctx.fillStyle = ORANGE
  ctx.font = 'bold 28px "Public Sans Bold"'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('nammeshub.com.ng', MARGIN, height - 52)
}
