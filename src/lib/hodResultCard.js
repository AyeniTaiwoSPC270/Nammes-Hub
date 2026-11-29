// The 1200x630 result card, drawn in the browser so a student can post it to a WhatsApp status
// without a server round-trip. System fonts only: `api/_lib/fonts.js` is server-only and importing it
// here would break the bundle (and the file is only registered for the card renderers).
//
// The card is static by design. It says what the record says; it never claims a match is live.

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const FONT = '"Public Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
const GREEN = '#0b2417'
const ORANGE = '#ff5a1f'
const WHITE = '#ffffff'
const MUTED = 'rgba(255,255,255,0.66)'

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut}…`
}

/** Draw the card. Kept separate from the blob so a test or a preview can pass its own context. */
export function drawResultCard(ctx, payload) {
  const {
    editionName = 'NAMMES HOD Games',
    sportName = '',
    stage = '',
    dateLabel = '',
    homeLabel = 'TBD',
    awayLabel = 'TBD',
    homeScore = null,
    awayScore = null,
    pens = null,
    championLabel = null,
  } = payload || {}

  ctx.fillStyle = GREEN
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  ctx.fillStyle = ORANGE
  ctx.fillRect(0, 0, CARD_WIDTH, 10)

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = ORANGE
  ctx.font = `600 24px ${FONT}`
  ctx.fillText(fitText(ctx, String(editionName).toUpperCase(), 1040), 80, 120)

  ctx.fillStyle = MUTED
  ctx.font = `400 24px ${FONT}`
  const meta = [sportName, stage, dateLabel].filter(Boolean).join(' · ')
  ctx.fillText(fitText(ctx, meta, 1040), 80, 172)

  const scoreText = homeScore == null || awayScore == null ? 'v' : `${homeScore} – ${awayScore}`
  ctx.font = `700 56px ${FONT}`
  const home = fitText(ctx, homeLabel, 360)
  const away = fitText(ctx, awayLabel, 360)
  const homeWidth = ctx.measureText(home).width
  const scoreWidth = ctx.measureText(scoreText).width
  const gap = 24

  let x = 80
  ctx.fillStyle = WHITE
  ctx.fillText(home, x, 320)
  x += homeWidth + gap

  ctx.fillStyle = ORANGE
  ctx.fillText(scoreText, x, 320)
  x += scoreWidth + gap

  ctx.fillStyle = WHITE
  ctx.fillText(away, x, 320)

  if (pens) {
    ctx.fillStyle = MUTED
    ctx.font = `500 22px ${FONT}`
    ctx.fillText(pens, 80, 366)
  }

  if (championLabel) {
    ctx.font = `700 22px ${FONT}`
    const label = fitText(ctx, String(championLabel).toUpperCase(), 900)
    const width = ctx.measureText(label).width + 44
    ctx.fillStyle = ORANGE
    ctx.beginPath()
    ctx.roundRect(80, 420, width, 52, 26)
    ctx.fill()
    ctx.fillStyle = WHITE
    ctx.fillText(label, 102, 455)
  }

  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.fillRect(80, 540, 1040, 1)

  ctx.fillStyle = MUTED
  ctx.font = `400 20px ${FONT}`
  ctx.fillText('nammeshub.com.ng', 80, 580)
  ctx.textAlign = 'right'
  ctx.fillText('OFFICIAL RESULT · NAMMES UNILAG', 1120, 580)
  ctx.textAlign = 'left'
}

function loadFonts() {
  // Document fonts finish after first paint; drawing before Public Sans is ready silently falls back
  // and the card that reaches WhatsApp is not the card the design uses.
  if (typeof document !== 'undefined' && document.fonts?.ready) return document.fonts.ready
  return Promise.resolve()
}

export async function resultCardBlob(payload) {
  if (typeof document === 'undefined') throw new Error('A result card is drawn in the browser.')
  await loadFonts()
  const canvas = document.createElement('canvas')
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  drawResultCard(canvas.getContext('2d'), payload)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the card.'))), 'image/png')
  })
}

/**
 * Share through the native sheet where the browser has one, otherwise download the PNG. Returns
 * 'shared' | 'downloaded' so the button can say what happened; a cancelled share throws the same
 * AbortError the sheet does, and the caller treats it as no-op rather than an error toast.
 *
 * `url` is carried in the text rather than in `share.url`: most targets drop the URL field when a file is
 * attached, and a result shared to a WhatsApp group is only useful if the group can open the match it is about.
 * When the sheet cannot take files, the link is shared on its own instead of a picture nobody can tap; when
 * there is no sheet at all the PNG downloads and the link is copied so it can still be pasted.
 */
export async function shareResultCard(payload, { filename = 'nammes-hod-result.png', url = null, text = null } = {}) {
  const blob = await resultCardBlob(payload)
  const file = new File([blob], filename, { type: 'image/png' })
  const title = 'NAMMES HOD Games result'
  const message = [text, url].filter(Boolean).join('\n')

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title, ...(message ? { text: message } : {}) })
    return 'shared'
  }

  if (typeof navigator !== 'undefined' && navigator.share && url) {
    await navigator.share({ title, text: message, url })
    return 'shared'
  }

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  URL.revokeObjectURL(objectUrl)

  if (url) {
    try {
      await navigator.clipboard?.writeText(url)
    } catch {
      // Clipboard blocked: the card still downloaded, the link is simply not pre-copied.
    }
  }
  return 'downloaded'
}
