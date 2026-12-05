import { describe, expect, it } from 'vitest'
import { renderMerchCard } from './merchCardRender.js'

// A Buffer with no image in it is what a truncated upload or a half-downloaded photo looks like to
// `loadImage`. The card must still come back: the share is not worth failing over a photograph.
describe('renderMerchCard', () => {
  it('draws a PNG with no photo and with an unreadable one', async () => {
    for (const imageBuffer of [null, Buffer.from('not an image')]) {
      const png = await renderMerchCard({ name: 'NAMMES hoodie', price: '₦12,000', imageBuffer })
      expect(Buffer.isBuffer(png)).toBe(true)
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
      expect(png.readUInt32BE(16)).toBe(1200)
      expect(png.readUInt32BE(20)).toBe(630)
    }
  })
})
