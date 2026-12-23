import { createCanvas, loadImage } from '@napi-rs/canvas'
import { describe, expect, it } from 'vitest'
import { renderStoryCard, renderStoryPageCard, renderStorySocial } from './storyCardRender.js'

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

  it.each(['spotlight', 'blog'])('draws a 2160x2700 %s social picture whatever is missing', async (type) => {
    const long = 'A very long line about furnaces '.repeat(12)
    for (const card of [{ title: 'Short', name: 'A' }, { title: long, name: long, summary: long, quote: long, minutes: 3, imageBuffer: photo }]) {
      expect(await size(await renderStorySocial(type, card))).toEqual([2160, 2700])
    }
  })

  it.each(['spotlight', 'blog'])('draws the %s list card', async (type) => {
    expect(await size(await renderStoryPageCard(type))).toEqual([1200, 630])
  })
})
