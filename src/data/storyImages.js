import { supabase } from '../lib/supabaseClient'
import { ownFolderPath } from '../lib/uploadPath'

const MAX_WIDTH = 1600
const MAX_BYTES = 10 * 1024 * 1024

/** Scales a picture down before it is stored, so a phone photo does not cost every reader five megabytes. */
async function downscale(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_WIDTH / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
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
