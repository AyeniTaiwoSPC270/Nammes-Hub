import { supabase } from '../lib/supabaseClient'
import { ownFolderPath } from '../lib/uploadPath'

const MAX_WIDTH = 1600
const MAX_BYTES = 10 * 1024 * 1024

const UNREADABLE = 'Your phone could not open that picture. Take a screenshot of it and upload the screenshot.'

/**
 * Decodes a picture. `createImageBitmap` refuses some phone files that an `<img>` still opens, so that is the
 * second try. The bytes are read first because a file picked from a cloud gallery may not be on the phone yet.
 */
export async function decodeImage(file) {
  let copy
  try {
    copy = new Blob([await file.arrayBuffer()], { type: file.type })
  } catch {
    throw new Error(UNREADABLE)
  }
  try {
    return await createImageBitmap(copy)
  } catch {
    const url = URL.createObjectURL(copy)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    } catch {
      throw new Error(UNREADABLE)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Scales a picture down before it is stored, so a phone photo does not cost every reader five megabytes. */
async function downscale(file) {
  const bitmap = await decodeImage(file)
  const scale = Math.min(1, MAX_WIDTH / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read that picture.'))), 'image/jpeg', 0.86),
  )
}

/** Uploads into the caller's own folder (the only place a non-admin may write) and returns the public URL. */
export async function uploadStoryImage(file, userId) {
  if (!file?.type?.startsWith('image/')) throw new Error('Please choose a picture.')
  if (file.size > MAX_BYTES) throw new Error('Picture must be smaller than 10MB.')
  const blob = await downscale(file)
  const path = ownFolderPath(userId, `${file.name.replace(/\.[^.]*$/, '')}.jpg`)
  const { error } = await supabase.storage.from('story-images').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return supabase.storage.from('story-images').getPublicUrl(path).data.publicUrl
}
