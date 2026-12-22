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

// The rest of the site. A few shared shapes, so each drawing stays a few lines.
const sheet = (x) => box(x, 620, 55, 520, 520, PAPER, 22)

function pill(x, text, left, top, width, fill, colour) {
  box(x, left, top, width, 52, fill, 12)
  label(x, text, left + width / 2, top + 27, 22, colour, 'center')
}

function field(x, name, top) {
  label(x, name, 668, top, 20)
  box(x, 668, top + 18, 424, 50, CREAM, 10)
}

function disc(x, left, top, radius, fill) {
  x.fillStyle = fill
  x.beginPath()
  x.arc(left, top, radius, 0, Math.PI * 2)
  x.fill()
}

function tiles(x, names) {
  names.forEach((name, i) => {
    const left = 620 + (i % 2) * 268
    const top = 135 + Math.floor(i / 2) * 188
    box(x, left, top, 252, 170, i % 3 ? ORANGE : LEAF, 18)
    label(x, name, left + 126, top + 86, 34, '#fff', 'center')
  })
}

Object.assign(drawings, {
  contact(x) {
    sheet(x)
    field(x, 'Name', 100)
    field(x, 'Email', 200)
    label(x, 'Message', 668, 300, 20)
    box(x, 668, 318, 424, 140, CREAM, 10)
    pill(x, 'Send', 668, 488, 150, ORANGE, '#fff')
  },

  excos(x) {
    const roles = ['President', 'Vice President', 'Gen. Secretary', 'Fin. Secretary']
    roles.forEach((role, i) => {
      const left = 620 + (i % 2) * 268
      const top = 55 + Math.floor(i / 2) * 268
      box(x, left, top, 252, 252, PAPER, 18)
      disc(x, left + 126, top + 92, 56, i % 2 ? PEACH : '#e6f0ea')
      disc(x, left + 126, top + 76, 20, i % 2 ? ORANGE : LEAF)
      box(x, left + 92, top + 102, 68, 34, i % 2 ? ORANGE : LEAF, 17)
      label(x, role, left + 126, top + 188, 22, GREEN, 'center')
      bar(x, left + 66, top + 214, 120)
    })
  },

  forms(x) {
    sheet(x)
    box(x, 620, 55, 520, 20, ORANGE, 8)
    for (let q = 0; q < 3; q++) {
      const top = 118 + q * 132
      bar(x, 668, top, 320, GREEN, 18)
      for (let o = 0; o < 2; o++) {
        disc(x, 682, top + 50 + o * 36, 13, o === 0 && q < 2 ? LEAF : LINE)
        bar(x, 710, top + 44 + o * 36, 220 - o * 60)
      }
    }
    pill(x, 'Submit', 668, 505, 170, GREEN, '#fff')
  },

  cgpa(x) {
    box(x, 660, 45, 440, 540, PAPER, 26)
    box(x, 692, 77, 376, 130, GREEN, 14)
    label(x, 'CGPA', 716, 112, 24, '#a9c2b5')
    label(x, '— . ——', 1044, 164, 54, '#fff', 'right')
    ;['A', 'B', 'C', 'D', 'E', 'F', '+', '−', '='].forEach((key, i) => {
      const left = 692 + (i % 3) * 130
      const top = 232 + Math.floor(i / 3) * 112
      box(x, left, top, 116, 96, key === '=' ? ORANGE : CREAM, 14)
      label(x, key, left + 58, top + 50, 34, key === '=' ? '#fff' : GREEN, 'center')
    })
  },

  curriculum(x) {
    ;['100L', '200L', '300L', '400L', '500L'].forEach((level, i) => {
      const left = 600 + i * 74
      const top = 470 - i * 100
      box(x, left, top, 560 - i * 74, 84, i % 2 ? CREAM : PAPER, 14)
      label(x, level, left + 24, top + 43, 30, i % 2 ? ORANGE : LEAF)
    })
  },

  privacy(x) {
    sheet(x)
    x.fillStyle = LEAF
    x.beginPath()
    x.moveTo(880, 110)
    x.lineTo(1040, 170)
    x.bezierCurveTo(1040, 360, 980, 460, 880, 520)
    x.bezierCurveTo(780, 460, 720, 360, 720, 170)
    x.closePath()
    x.fill()
    x.strokeStyle = '#fff'
    x.lineWidth = 26
    x.lineCap = 'round'
    x.lineJoin = 'round'
    x.beginPath()
    x.moveTo(815, 300)
    x.lineTo(862, 350)
    x.lineTo(950, 245)
    x.stroke()
  },

  follow(x) {
    tiles(x, ['Instagram', 'WhatsApp', 'LinkedIn', 'YouTube'])
  },

  practice(x) {
    sheet(x)
    bar(x, 668, 108, 424, CREAM, 18)
    bar(x, 668, 108, 190, ORANGE, 18)
    bar(x, 668, 172, 400, GREEN, 24)
    bar(x, 668, 212, 260, GREEN, 24)
    ;['A', 'B', 'C', 'D'].forEach((letter, i) => {
      const top = 270 + i * 70
      box(x, 668, top, 424, 56, i === 1 ? '#e6f0ea' : CREAM, 12)
      label(x, letter, 696, top + 29, 24, i === 1 ? LEAF : GREEN, 'center')
      bar(x, 730, top + 22, [240, 190, 280, 160][i], i === 1 ? LEAF : LINE)
    })
  },

  make(x) {
    sheet(x)
    label(x, 'New question', 668, 112, 30)
    box(x, 668, 150, 424, 90, CREAM, 12)
    ;[ORANGE, LEAF, '#2563eb', '#a85c00'].forEach((fill, i) => {
      const top = 264 + i * 62
      box(x, 668, top, 424, 50, fill, 10)
      bar(x, 694, top + 19, 210, 'rgba(255,255,255,0.75)')
    })
    disc(x, 1110, 540, 54, ORANGE)
    label(x, '+', 1110, 538, 64, '#fff', 'center')
  },

  play(x) {
    box(x, 735, 40, 290, 550, '#000904', 44)
    box(x, 751, 56, 258, 518, PAPER, 30)
    label(x, 'Game code', 880, 150, 26, GREEN, 'center')
    for (let i = 0; i < 4; i++) box(x, 773 + i * 55, 190, 48, 66, CREAM, 10)
    bar(x, 783, 300, 194, LINE, 40)
    pill(x, 'Join', 783, 370, 194, ORANGE, '#fff')
    x.drawImage(mark, 844, 462, 72, 72)
  },

  battle(x) {
    for (const [left, name, fill] of [[610, 'You', LEAF], [930, 'Friend', ORANGE]]) {
      box(x, left, 150, 220, 330, PAPER, 22)
      disc(x, left + 110, 260, 62, fill)
      label(x, name, left + 110, 370, 30, GREEN, 'center')
      bar(x, left + 40, 420, 140, fill, 18)
    }
    disc(x, 880, 315, 62, CREAM)
    label(x, 'VS', 880, 317, 40, GREEN, 'center')
  },

  set(x) {
    box(x, 690, 90, 440, 450, '#2d4a3b', 22)
    box(x, 650, 70, 440, 450, PAPER, 22)
    label(x, '?', 870, 240, 190, ORANGE, 'center')
    bar(x, 730, 390, 280, GREEN, 20)
    pill(x, 'Start', 790, 432, 160, LEAF, '#fff')
  },

  login(x) {
    sheet(x)
    x.drawImage(mark, 836, 90, 88, 88)
    field(x, 'Email', 220)
    field(x, 'Password', 322)
    pill(x, 'Sign in', 668, 448, 424, GREEN, '#fff')
  },
})

for (const [slug, draw] of Object.entries(drawings)) {
  const canvas = createCanvas(1200, 630)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = GREEN
  ctx.fillRect(0, 0, 1200, 630)
  draw(ctx)
  writeFileSync(`scripts/og-photos/${slug}.jpg`, canvas.toBuffer('image/jpeg', 90))
  console.log(`[og-mockups] ${slug}.jpg`)
}
