import { describe, it, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { renderOpportunityCard, opportunityCardMeta, OG_WIDTH, OG_HEIGHT } from './opportunityCardRender.js'
import { ensureFonts } from './fonts.js'

ensureFonts()

function flyerBuffer() {
  const canvas = createCanvas(800, 1200)
  const context = canvas.getContext('2d')
  context.fillStyle = '#0f766e'
  context.fillRect(0, 0, 800, 1200)
  return canvas.toBuffer('image/png')
}

// PNG layout: 8-byte signature, 4-byte IHDR length, "IHDR", then width and height as uint32.
const pngSize = (buffer) => ({ width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) })

describe('opportunityCardMeta', () => {
  it('joins the organisation, the type and the deadline', () => {
    expect(opportunityCardMeta({ org: 'Shell Nigeria', type: 'Internship', deadline: '2026-12-31' })).toBe(
      'Shell Nigeria · Internship · Closes 31 December 2026',
    )
  })

  it('drops the parts that were left out', () => {
    expect(opportunityCardMeta({ org: 'Shell Nigeria' })).toBe('Shell Nigeria')
    expect(opportunityCardMeta({})).toBe('')
  })
})

describe('renderOpportunityCard', () => {
  it('draws a 1200x630 PNG with no flyer and no logo', async () => {
    const buffer = await renderOpportunityCard({ title: 'Shell internship', org: 'Shell', type: 'Internship' })
    expect(buffer.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(pngSize(buffer)).toEqual({ width: OG_WIDTH, height: OG_HEIGHT })
  })

  it('draws the flyer behind the scrim', async () => {
    const buffer = await renderOpportunityCard({
      title: 'Shell internship',
      org: 'Shell',
      type: 'Internship',
      deadline: '2026-12-31',
      imageBuffer: flyerBuffer(),
    })
    expect(pngSize(buffer)).toEqual({ width: OG_WIDTH, height: OG_HEIGHT })
  })

  it('survives an unreadable upload and an empty title', async () => {
    const buffer = await renderOpportunityCard({ title: '', imageBuffer: Buffer.from('not an image') })
    expect(pngSize(buffer)).toEqual({ width: OG_WIDTH, height: OG_HEIGHT })
  })
})
