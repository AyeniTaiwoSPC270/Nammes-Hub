/**
 * Builds the NAMMES Hub product mark — the crest simplified to a gear badge
 * with an NH monogram.
 *
 * One geometry definition, two SVGs and every PNG, because a letter path that
 * exists in two files is a letter path that will disagree with itself.
 *
 *   public/nammes-hub-mark.svg        full colour, the source of truth
 *   public/nammes-hub-mark-mono.svg   one colour, currentColor, for watermarks
 *   public/mark/*.png                 raster exports
 *
 * Every number below was read off the approved artwork by scanning it: radii,
 * tooth angles, stem widths and the gradient stops are measurements, not taste.
 *
 *   node scripts/nammes-hub-mark.mjs
 */
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const VIEW = 256
const C = VIEW / 2

// The badge is full-bleed: the tooth tips touch the 256 box, so the mark is
// exactly as wide as its viewBox. ROOT is the notch floor and TIP the tooth
// crown; the second pair is the same silhouette pulled in by the 6-unit border.
const ROOT = 103
const TIP = 128
const RIM = 6
const HALF_TIP = 9
const HALF_ROOT = 13.5
const TEETH = Array.from({ length: 8 }, (_, i) => i * 45)

// Plate stack, outward: cream disc, 4-unit brass ring, 2-unit ink line.
const PLATE = 70.4
const BRASS_RING = 74.4
const PLATE_EDGE = 76.5

const INK = '#153f33'
const CREAM = '#f2ead7'
const BRASS = '#f1dd9c'
const KEYLINE = '#cfb06e'

// Sampled down the badge at x=0: deep green at the crown, olive where it meets
// the plate, bright orange at the equator, brick red at the foot.
const GRADIENT = `
    <linearGradient id="crest" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${VIEW}">
      <stop offset="0" stop-color="#1c4f3b"/>
      <stop offset="0.04" stop-color="#235644"/>
      <stop offset="0.12" stop-color="#265848"/>
      <stop offset="0.16" stop-color="#335d43"/>
      <stop offset="0.22" stop-color="#4a6540"/>
      <stop offset="0.34" stop-color="#8a7531"/>
      <stop offset="0.5" stop-color="#e18f28"/>
      <stop offset="0.8" stop-color="#bd5225"/>
      <stop offset="1" stop-color="#b64a24"/>
    </linearGradient>`

const f = (n) => Number(n.toFixed(2))
const pol = (r, deg) => {
  const rad = (deg * Math.PI) / 180
  return { x: C + r * Math.sin(rad), y: C - r * Math.cos(rad) }
}
const p = (v) => `${f(v.x)} ${f(v.y)}`
const lerp = (from, to, dist) => {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  return { x: from.x + (dx / len) * dist, y: from.y + (dy / len) * dist }
}

/**
 * The gear silhouette: an eight-tooth polygon. Corners are rounded with short
 * quadratics (~4 units, matching the artwork) because a hard corner reads as a
 * cut in the tooth once the badge is 32px wide.
 *
 * `root`/`tip` are passed in so the gradient layer can be the same shape pushed
 * in by the border width — that is how the dark rim is drawn, without a stroke
 * whose inside half a clip path would have to hide.
 */
function gear(root, tip) {
  const R = 4
  const notchSweep = (R / root) * (180 / Math.PI)
  const segments = []

  for (let i = 0; i < TEETH.length; i++) {
    const a = TEETH[i]
    const baseL = pol(root, a - HALF_ROOT)
    const tipL = pol(tip, a - HALF_TIP)
    const tipR = pol(tip, a + HALF_TIP)
    const baseR = pol(root, a + HALF_ROOT)

    if (i === 0) segments.push(`M ${p(pol(root, a - HALF_ROOT - notchSweep))}`)
    // The notch flank arrives from the previous tooth as an arc on the root.
    segments.push(`A ${f(root)} ${f(root)} 0 0 1 ${p(pol(root, a - HALF_ROOT - notchSweep))}`)

    // corner: arc -> flank
    const c1a = pol(root, a - HALF_ROOT - notchSweep)
    const c1b = lerp(baseL, tipL, R)
    segments.push(`Q ${p(baseL)} ${p(c1b)}`)
    segments.push(`L ${p(lerp(tipL, baseL, R))}`)

    // corner: flank -> crown
    segments.push(`Q ${p(tipL)} ${p(lerp(tipL, tipR, R))}`)
    segments.push(`L ${p(lerp(tipR, tipL, R))}`)

    // corner: crown -> flank
    segments.push(`Q ${p(tipR)} ${p(lerp(tipR, baseR, R))}`)
    segments.push(`L ${p(lerp(baseR, tipR, R))}`)

    // corner: flank -> arc
    segments.push(`Q ${p(baseR)} ${p(pol(root, a + HALF_ROOT + notchSweep))}`)
    void c1a
  }
  // Close with the arc across the last notch.
  segments.push(`A ${f(root)} ${f(root)} 0 0 1 ${p(pol(root, -HALF_ROOT - notchSweep))}`)
  return segments.join(' ')
}

const OUTER = gear(ROOT, TIP)
const INNER = gear(ROOT - RIM, TIP - RIM)

/**
 * NH as filled outlines, not text — a favicon cannot wait on a webfont. The two
 * letters share one stem in the approved mark: the N's right stem is the H's
 * left stem, which is why the monogram is 97 wide and not 110.
 *
 * Cap height 69 (-34.5..34.5), stroke 13, diagonal 14.5 wide horizontally.
 * Every subpath winds the same way so the nonzero fill unions them.
 */
const NH =
  'M-48 -34.5h13v69h-13z' + // N stem
  'M-48 -34.5L-33.5 -34.5L8 34.5L-6.5 34.5z' + // N diagonal
  'M-6.5 -34.5h13v69h-13z' + // shared stem
  'M35.5 -34.5h13v69h-13z' + // H stem
  'M-6.5 -7h55v12.5h-55z' // H crossbar

const monogram = (attrs) => `<g transform="translate(${C} ${C})"><path ${attrs} d="${NH}"/></g>`

function svg({ size, mono }) {
  const inner = mono
    ? // One solid silhouette with the monogram punched through, so a watermark
      // at low opacity picks up what it sits on instead of a grey plate.
      `<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="${VIEW}" height="${VIEW}">
         <rect x="0" y="0" width="${VIEW}" height="${VIEW}" fill="#fff"/>
         ${monogram('fill="#000"')}
       </mask>
       <g mask="url(#cut)">
         <path fill="currentColor" d="${OUTER}"/>
       </g>`
    : `<path fill="${INK}" d="${OUTER}"/>
       <path fill="url(#crest)" d="${INNER}"/>
       <circle cx="${C}" cy="${C}" r="${PLATE_EDGE}" fill="${INK}"/>
       <circle cx="${C}" cy="${C}" r="${BRASS_RING}" fill="${BRASS}"/>
       <circle cx="${C}" cy="${C}" r="${PLATE}" fill="${CREAM}"/>
       ${monogram(`fill="none" stroke="${KEYLINE}" stroke-width="5" stroke-linejoin="round"`)}
       ${monogram(`fill="${INK}"`)}`

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${VIEW} ${VIEW}" role="img" aria-label="NAMMES Hub">${
    mono ? '' : `<defs>${GRADIENT}</defs>`
  }${inner}</svg>`
}

async function png(markup, size, file, background) {
  const img = await loadImage(Buffer.from(markup))
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, size, size)
  }
  // An avatar is cropped to a circle by every platform that shows it, so the
  // silhouette is drawn at 88% and its teeth survive the crop.
  const dim = background ? size * 0.88 : size
  ctx.drawImage(img, (size - dim) / 2, (size - dim) / 2, dim, dim)
  await writeFile(file, canvas.toBuffer('image/png'))
}

const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'public', 'mark')
await mkdir(out, { recursive: true })

const colour = svg({ size: VIEW, mono: false })
const mono = svg({ size: VIEW, mono: true })

await writeFile(path.join(root, 'public', 'nammes-hub-mark.svg'), colour)
await writeFile(path.join(root, 'public', 'nammes-hub-mark-mono.svg'), mono)

for (const size of [512, 256, 192, 128, 96, 64, 48, 32]) {
  await png(colour, size, path.join(out, `nammes-hub-mark-${size}.png`))
}
// Posters and cards want a white mark to sit on a photograph.
await png(mono.replaceAll('currentColor', '#ffffff'), 512, path.join(out, 'nammes-hub-mark-white-512.png'))
for (const size of [1024, 180]) {
  await png(colour, size, path.join(out, `nammes-hub-avatar-${size}.png`), CREAM)
}

console.log('wrote public/nammes-hub-mark.svg, public/nammes-hub-mark-mono.svg and the PNG exports')
