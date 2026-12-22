import { createCanvas, loadImage } from '@napi-rs/canvas'
import { describe, expect, it } from 'vitest'
import { renderStoryCard, renderStoryPageCard } from './storyCardRender.js'

const size = async (buffer) => {
  const image = await loadImage(buffer)
  return [image.width, image.height]
}
const photo = createCanvas(40, 60).toBuffer('image/png')

describe('story share cards', () => {
  it.each(['spotlight', 'blog'])('draws a 1200x630 %s card with and without a picture', async (type) => {
    const card = { title: 'A very long headline about furnaces '.repeat(6), summary: 'Summary', minutes: 3 }
    for (const imageBuffer of [photo, null, Buffer.from('not a picture')]) {
      expect(await size(await renderStoryCard(type, { ...card, imageBuffer, markBuffer: null }))).toEqual([1200, 630])
    }
  })

  it.each(['spotlight', 'blog'])('draws the %s list card', async (type) => {
    expect(await size(await renderStoryPageCard(type))).toEqual([1200, 630])
  })
})
