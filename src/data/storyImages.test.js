import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/supabaseClient', () => ({ supabase: {} }))
const { decodeImage } = await import('./storyImages')

const file = { type: 'image/jpeg', arrayBuffer: async () => new ArrayBuffer(4) }
const imageThat = (decode) =>
  class {
    decode = decode
  }

afterEach(() => vi.unstubAllGlobals())

describe('decodeImage', () => {
  it('falls back to an <img> when createImageBitmap refuses the file', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('The source image could not be decoded.')))
    vi.stubGlobal('Image', imageThat(async () => {}))
    await expect(decodeImage(file)).resolves.toBeInstanceOf(globalThis.Image)
  })

  it('says what to do when neither can open it, or the file cannot be read', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('no')))
    vi.stubGlobal('Image', imageThat(async () => Promise.reject(new Error('no'))))
    await expect(decodeImage(file)).rejects.toThrow('screenshot')
    await expect(decodeImage({ ...file, arrayBuffer: async () => Promise.reject(new Error('gone')) })).rejects.toThrow('screenshot')
  })
})
