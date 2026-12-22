#!/usr/bin/env node
// Draws the illustrated artwork for the share cards that have no real picture of their subject, into
// scripts/og-photos/. Run it by hand after changing a drawing, then `node scripts/build-og-cards.mjs`.
//
// Deliberately no names, scores or dates: a mockup must not read as real news, a real listing or a real result.
import { readFileSync, writeFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ensureFonts } from '../api/_lib/fonts.js'

const GREEN = '#0b2417'
const LEAF = '#1f6b3a'
const ORANGE = '#ff5a1f'
const PEACH = '#fff0e6'
const PAPER = '#fcf9f8'
const CREAM = '#efeae0'
const LINE = '#d9d6cd'

ensureFonts()
const mark = await loadImage(readFileSync('public/mark/nammes-hub-mark-512.png'))

function box(x, left, top, width, height, fill, radius = 16) {
  x.fillStyle = fill
  x.beginPath()
  x.roundRect(left, top, width, height, radius)
  x.fill()
}

function label(x, text, left, top, size, colour = GREEN, align = 'left') {
  x.font = `bold ${size}px "Public Sans Bold"`
  x.fillStyle = colour
  x.textAlign = align
  x.textBaseline = 'middle'
  x.fillText(text, left, top)
  x.textAlign = 'left'
}

// A grey bar standing in for a line of writing.
const bar = (x, left, top, width, fill = LINE, height = 12) => box(x, left, top, width, height, fill, height / 2)

const drawings = {
  about(x) {
    const tiles = ['Outlines', 'Timetable', 'Calendar', 'Events', null, 'News', 'Resources', 'Quizzes', 'Awards']
    tiles.forEach((name, i) => {
      const left = 600 + (i % 3) * 188
      const top = 45 + Math.floor(i / 3) * 184
      box(x, left, top, 172, 168, name ? PAPER : CREAM)
      if (!name) return x.drawImage(mark, left + 26, top + 24, 120, 120)
      box(x, left + 22, top + 26, 52, 52, i % 2 ? PEACH : '#e6f0ea', 12)
      box(x, left + 38, top + 42, 20, 20, i % 2 ? ORANGE : LEAF, 5)
      label(x, name, left + 22, top + 128, 23)
    })
  },

  news(x) {
    box(x, 620, 45, 520, 540, PAPER, 22)
    box(x, 644, 69, 472, 220, LEAF, 14)
    x.drawImage(mark, 820, 119, 120, 120)
    box(x, 644, 312, 112, 34, PEACH, 17)
    label(x, 'NEWS', 700, 330, 16, ORANGE, 'center')
    bar(x, 644, 370, 460, GREEN, 22)
    bar(x, 644, 406, 340, GREEN, 22)
    for (const [i, width] of [472, 446, 466, 300].entries()) bar(x, 644, 456 + i * 30, width)
  },

  opportunities(x) {
    const rows = ['Scholarship', 'Internship', 'Fellowship']
    rows.forEach((kind, i) => {
      const top = 45 + i * 184
      box(x, 600, top, 560, 168, PAPER, 18)
      box(x, 624, top + 26, 170, 36, i === 1 ? '#e6f0ea' : PEACH, 18)
      label(x, kind, 709, top + 45, 19, i === 1 ? LEAF : ORANGE, 'center')
      bar(x, 624, top + 88, 330, GREEN, 18)
      bar(x, 624, top + 126, 240)
      box(x, 1012, top + 96, 122, 46, ORANGE, 10)
      label(x, 'Apply', 1073, top + 120, 20, '#fff', 'center')
    })
  },

  outlines(x) {
    box(x, 700, 40, 440, 520, '#2d4a3b', 18)
    box(x, 670, 58, 440, 520, CREAM, 18)
    box(x, 638, 76, 440, 520, PAPER, 18)
    label(x, 'Course outline', 670, 124, 30)
    box(x, 670, 156, 72, 7, ORANGE, 3)
    for (let i = 0; i < 6; i++) {
      const top = 206 + i * 62
      box(x, 670, top - 18, 38, 38, '#e6f0ea', 19)
      label(x, String(i + 1), 689, top + 2, 18, LEAF, 'center')
      bar(x, 728, top - 12, [300, 250, 318, 220, 286, 240][i], GREEN)
      bar(x, 728, top + 10, [210, 160, 240, 150, 190, 170][i])
    }
  },

  resources(x) {
    box(x, 612, 70, 220, 90, ORANGE, 18)
    box(x, 612, 112, 540, 460, ORANGE, 22)
    box(x, 636, 146, 492, 402, PAPER, 16)
    const files = [['Lecture notes', 'PDF'], ['Slides', 'PPT'], ['Past questions', 'PDF'], ['Lab manual', 'DOC']]
    files.forEach(([name, type], i) => {
      const top = 168 + i * 94
      box(x, 660, top, 62, 72, i % 2 ? PEACH : '#e6f0ea', 10)
      label(x, type, 691, top + 37, 17, i % 2 ? ORANGE : LEAF, 'center')
      label(x, name, 744, top + 24, 24)
      bar(x, 744, top + 48, 200)
      box(x, 1052, top + 16, 44, 40, CREAM, 10)
      // Drawn rather than typed: the card font has no arrow glyph.
      box(x, 1071, top + 23, 6, 17, GREEN, 3)
      x.fillStyle = GREEN
      x.beginPath()
      x.moveTo(1063, top + 36)
      x.lineTo(1085, top + 36)
      x.lineTo(1074, top + 48)
      x.fill()
    })
  },

  'hod-games'(x) {
    box(x, 600, 45, 560, 540, PAPER, 22)
    // The trophy: cup, handles, stem and foot.
    x.strokeStyle = ORANGE
    x.lineWidth = 14
    for (const centre of [818, 942]) {
      x.beginPath()
      x.arc(centre, 135, 36, 0, Math.PI * 2)
      x.stroke()
    }
    x.fillStyle = ORANGE
    x.beginPath()
    x.moveTo(815, 85)
    x.lineTo(945, 85)
    x.bezierCurveTo(945, 190, 915, 215, 880, 215)
    x.bezierCurveTo(845, 215, 815, 190, 815, 85)
    x.fill()
    box(x, 868, 210, 24, 45, ORANGE, 4)
    box(x, 830, 250, 100, 26, GREEN, 6)

    for (const [left, level, fill] of [[640, '200L', LEAF], [970, '300L', ORANGE]]) {
      box(x, left, 320, 150, 110, fill, 16)
      label(x, level, left + 75, 377, 40, '#fff', 'center')
    }
    label(x, 'VS', 880, 377, 34, GREEN, 'center')
    ;['Football', 'Chess', 'Athletics'].forEach((sport, i) => {
      box(x, 636 + i * 166, 480, 152, 56, CREAM, 28)
      label(x, sport, 712 + i * 166, 509, 21, GREEN, 'center')
    })
  },
}

for (const [slug, draw] of Object.entries(drawings)) {
  const canvas = createCanvas(1200, 630)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = GREEN
  ctx.fillRect(0, 0, 1200, 630)
  draw(ctx)
  writeFileSync(`scripts/og-photos/${slug}.jpg`, canvas.toBuffer('image/jpeg', 90))
  console.log(`[og-mockups] ${slug}.jpg`)
}
