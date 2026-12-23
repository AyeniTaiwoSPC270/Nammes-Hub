import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ensureFonts } from './fonts.js'
import { wrapTitle, OG_WIDTH as W, OG_HEIGHT as H } from './newsCardRender.js'

// The share cards for Spotlight and Blog. They are drawn like the magazine layouts of their pages rather than
// like the other cards, which lay a title over a shaded photograph. Server-only, like the renderers beside it.

const GREEN = '#0b2417' // --color-green-900
const ORANGE = '#ff5a1f' // --color-orange-500
const ORANGE_DEEP = '#ae3200' // --color-orange-600
const ORANGE_LIGHT = '#ff9a5c'
const PAPER = '#fcf9f8'
const INK = '#000904'
const MUTED = '#424843'
const HAIRLINE = '#c2c8c1'
const WHITE = '#ffffff'

const bold = (size) => `bold ${size}px "Public Sans Bold"`
const regular = (size) => `${size}px "Public Sans"`

function start(background, width = W, height = H, scale = 1) {
  ensureFonts()
  const canvas = createCanvas(width * scale, height * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  ctx.textBaseline = 'top'
  return { canvas, ctx }
}

function box(ctx, x, y, width, height, color, radius = 0) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
  ctx.fill()
}

function text(ctx, value, x, y, font, color) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.fillText(value, x, y)
}

/** Lines of body copy; returns where the next thing can start. */
function paragraph(ctx, value, x, y, width, { font, color, lineHeight, lines }) {
  ctx.font = font
  const wrapped = wrapTitle(ctx, value, width, lines)
  wrapped.forEach((line, index) => text(ctx, line, x, y + index * lineHeight, font, color))
  return y + wrapped.length * lineHeight
}

/** A headline at the largest of `sizes` that fits in `lines`; the smallest size truncates. */
function headline(ctx, value, x, y, width, { sizes, lines, color }) {
  const words = String(value).split(/\s+/).filter(Boolean)
  const size =
    sizes.find((candidate) => {
      ctx.font = bold(candidate)
      return words.every((word) => ctx.measureText(word).width <= width) && !wrapTitle(ctx, value, width, lines).join(' ').endsWith('…')
    }) ?? sizes.at(-1)
  return paragraph(ctx, value, x, y, width, { font: bold(size), color, lineHeight: Math.round(size * 1.1), lines })
}

/** Cover-fit a picture into a rounded frame. `focusY` 0 keeps the top, where faces are. */
async function picture(ctx, buffer, x, y, width, height, focusY) {
  if (!buffer) return false
  try {
    const image = await loadImage(buffer)
    const scale = Math.max(width / image.width, height / image.height)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, 12)
    ctx.clip()
    ctx.drawImage(image, x + (width - image.width * scale) / 2, y + (height - image.height * scale) * focusY, image.width * scale, image.height * scale)
    ctx.restore()
    return true
  } catch {
    return false
  }
}

async function brand(ctx, markBuffer, x, y, color = GREEN) {
  let textX = x
  if (markBuffer) {
    try {
      const mark = await loadImage(markBuffer)
      ctx.drawImage(mark, x, y, 52, 52)
      textX = x + 66
    } catch {
      textX = x
    }
  }
  text(ctx, 'NAMMES HUB', textX, y + 13, bold(26), color)
}

async function spotlight(ctx, { kind, title, summary, imageBuffer, markBuffer }) {
  box(ctx, 0, 0, 24, 300, ORANGE)
  box(ctx, 770, 0, 430, H, GREEN)
  if (!(await picture(ctx, imageBuffer, 680, 48, 450, 534, 0.15))) text(ctx, '“', 880, 90, bold(420), ORANGE)

  text(ctx, ['SPOTLIGHT', kind].filter(Boolean).join(' · ').toUpperCase(), 72, 66, bold(26), ORANGE_DEEP)
  const below = headline(ctx, title, 72, 122, 560, { sizes: [92, 80, 68, 56], lines: 3, color: INK })
  if (summary) paragraph(ctx, summary, 72, below + 24, 540, { font: regular(32), color: MUTED, lineHeight: 44, lines: below > 390 ? 1 : 2 })
  await brand(ctx, markBuffer, 72, 524)
}

async function blog(ctx, { tag, minutes, title, summary, imageBuffer, markBuffer }) {
  text(ctx, ['THE NAMMES BLOG', tag].filter(Boolean).join(' · ').toUpperCase(), 64, 48, bold(26), ORANGE_DEEP)
  if (minutes) {
    const label = `${minutes} MIN READ`
    ctx.font = bold(26)
    text(ctx, label, W - 64 - ctx.measureText(label).width, 48, bold(26), ORANGE_DEEP)
  }
  box(ctx, 64, 98, W - 128, 8, GREEN)

  let width = W - 128
  if (imageBuffer) {
    box(ctx, 716, 146, 420, 438, WHITE, 14)
    ctx.strokeStyle = HAIRLINE
    ctx.lineWidth = 2
    ctx.stroke()
    if (await picture(ctx, imageBuffer, 730, 160, 392, 410, 0.3)) width = 610
  }

  const below = headline(ctx, title, 64, 148, width, { sizes: [80, 68, 58, 48, 42], lines: 3, color: INK })
  if (summary) {
    const top = below + 28
    const lines = below > 370 ? 1 : 2
    box(ctx, 64, top, 56, lines * 42, ORANGE, 10)
    paragraph(ctx, summary, 144, top, width - 80, { font: regular(30), color: INK, lineHeight: 42, lines })
  }
  await brand(ctx, markBuffer, 64, 526)
}

/** The card for one profile or post. Either buffer may be null and the card is still finished. */
export async function renderStoryCard(type, card) {
  const { canvas, ctx } = start(PAPER)
  await (type === 'spotlight' ? spotlight : blog)(ctx, card)
  return canvas.toBuffer('image/png')
}

/** The card for the list page, /spotlight or /blog. Type only, so it needs no photograph. */
export async function renderStoryPageCard(type, { markBuffer = null } = {}) {
  const dark = type === 'spotlight'
  const { canvas, ctx } = start(dark ? GREEN : PAPER)

  if (dark) {
    box(ctx, 0, 0, 24, 300, ORANGE)
    text(ctx, '“', 872, 44, bold(640), ORANGE)
    text(ctx, 'PEOPLE IN OUR FAMILY', 80, 92, bold(26), ORANGE_LIGHT)
    text(ctx, 'Spotlight', 74, 168, bold(176), WHITE)
    paragraph(ctx, 'Students, alumni, staff and teams doing wonderful things.', 80, 380, 760, { font: regular(40), color: '#d9ded9', lineHeight: 56, lines: 2 })
    box(ctx, 80, 514, 290, 72, PAPER, 12)
    await brand(ctx, markBuffer, 94, 524)
  } else {
    ctx.textAlign = 'center'
    text(ctx, 'STORIES · ADVICE · CAMPUS LIFE', W / 2, 68, bold(26), ORANGE_DEEP)
    text(ctx, 'The Blog', W / 2, 192, bold(150), INK)
    ctx.textAlign = 'left'
    box(ctx, 80, 130, W - 160, 10, GREEN)
    box(ctx, 80, 362, W - 160, 10, GREEN)
    box(ctx, 80, 410, 72, 72, ORANGE, 12)
    paragraph(ctx, 'Written by and for the metallurgical and materials engineering family.', 178, 410, 760, { font: regular(34), color: INK, lineHeight: 48, lines: 2 })
    await brand(ctx, markBuffer, 80, 524)
  }

  return canvas.toBuffer('image/jpeg', 90)
}

// ---- The tall picture an admin downloads and posts on Instagram or WhatsApp ----

const SOCIAL_W = 1080
const SOCIAL_H = 1350
const ADDRESS = 'nammeshub.com.ng'

/**
 * The largest of `sizes` whose wrapped lines fit the box; the smallest truncates. Returns where the text ends.
 * A double-barrelled surname may break after its hyphen, or one long word would shrink the whole title.
 */
function fitted(ctx, raw, x, y, width, height, { sizes, color, face = bold, leading = 1.05, middle = false }) {
  const value = String(raw).replace(/(\p{L}-)(?=\p{L})/gu, '$1 ')
  const words = value.split(/\s+/).filter(Boolean)
  const rows = (size) => Math.max(1, Math.floor(height / (size * leading)))
  const size =
    sizes.find((candidate) => {
      ctx.font = face(candidate)
      return words.every((word) => ctx.measureText(word).width <= width) && !wrapTitle(ctx, value, width, rows(candidate)).join(' ').endsWith('…')
    }) ?? sizes.at(-1)
  const font = face(size)
  const lineHeight = Math.round(size * leading)
  ctx.font = font
  const lines = wrapTitle(ctx, value, width, rows(size)).map((line) => line.replace(/(\p{L}-) (?=\p{L})/gu, '$1'))
  const top = middle ? y + Math.max(0, (height - lines.length * lineHeight) / 2) : y
  lines.forEach((line, index) => text(ctx, line, x, top + index * lineHeight, font, color))
  return top + lines.length * lineHeight
}

function rightText(ctx, value, right, y, font, color) {
  ctx.font = font
  text(ctx, value, right - ctx.measureText(value).width, y, font, color)
}

async function socialSpotlight(ctx, { kind, title, name, summary, quote, imageBuffer, markBuffer }) {
  box(ctx, 0, 0, 28, 430, ORANGE)
  box(ctx, 600, 0, 480, 985, GREEN)
  await brand(ctx, markBuffer, 76, 66)
  if (!(await picture(ctx, imageBuffer, 490, 206, 530, 680, 0))) text(ctx, '“', 690, 300, bold(520), ORANGE)

  fitted(ctx, ['SPOTLIGHT', kind].filter(Boolean).join(' · ').toUpperCase(), 76, 206, 394, 32, { sizes: [27, 24, 21, 18], color: ORANGE_DEEP })
  const below = fitted(ctx, title, 76, 254, 390, 400, { sizes: [104, 92, 80, 68, 56, 46, 38], color: INK })

  // With no quote in the story the headline takes the orange box, so the card never has a hole in it.
  const boxed = quote || summary
  if (quote && summary) fitted(ctx, summary, 76, below + 28, 380, 870 - below - 28, { sizes: [33, 29, 26], color: MUTED, face: regular, leading: 1.4 })
  if (boxed) {
    box(ctx, 76, 935, 944, 284, ORANGE, 16)
    if (quote) text(ctx, '“', 112, 906, bold(200), GREEN)
    fitted(ctx, boxed, 128, 989, 840, 190, { sizes: [43, 39, 35, 31, 27], color: WHITE, leading: 1.32, middle: true })
  }

  fitted(ctx, name, 76, 1268, 640, 34, { sizes: [27, 24, 21], color: GREEN })
  rightText(ctx, ADDRESS, 1020, 1268, bold(27), ORANGE_DEEP)
}

async function socialBlog(ctx, { minutes, title, summary, imageBuffer, markBuffer }) {
  await brand(ctx, markBuffer, 64, 60, WHITE)
  rightText(ctx, 'BLOG', 1016, 73, bold(27), ORANGE)
  fitted(ctx, title, 64, 186, 952, 420, { sizes: [118, 104, 90, 78, 66, 56, 48], color: WHITE, leading: 1.04 })

  box(ctx, 580, 690, 500, 470, ORANGE)
  const pictured = await picture(ctx, imageBuffer, 64, 650, 956, 470, 0.4)
  if (!pictured) {
    // No photograph: the summary becomes the picture.
    box(ctx, 64, 650, 956, 470, PAPER, 12)
    fitted(ctx, summary || title, 116, 700, 850, 370, { sizes: [72, 64, 56, 48, 40, 34], color: GREEN, leading: 1.25, middle: true })
  }
  const note = pictured && summary ? summary : minutes ? `${minutes} min read` : ''
  if (note) fitted(ctx, note, 64, 1196, 480, 96, { sizes: [33, 29, 26, 23], color: WHITE, face: regular, leading: 1.35 })
  rightText(ctx, `${ADDRESS}/blog`, 1016, 1254, bold(28), WHITE)
}

/** A 4:5 picture at twice Instagram's width, as a JPEG because a phone's gallery and WhatsApp both take one. */
export async function renderStorySocial(type, card) {
  const spot = type === 'spotlight'
  const { canvas, ctx } = start(spot ? PAPER : GREEN, SOCIAL_W, SOCIAL_H, 2)
  await (spot ? socialSpotlight : socialBlog)(ctx, card)
  return canvas.toBuffer('image/jpeg', 92)
}
