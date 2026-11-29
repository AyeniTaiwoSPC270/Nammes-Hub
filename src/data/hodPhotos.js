import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { HOD_QUERY_KEY } from './hod'

// Photos of one fixture, in the events module's shape: many rows, files in the shared `event-gallery`
// bucket under `hod/<matchId>/`. A second bucket would mean a second set of storage policies, and there is
// nothing about these files the events bucket cannot hold.
//
// The alternatives were the old `hod_matches.photo_url` (one link off-site, and the folder's permissions
// are somebody else's problem) and a Google Drive integration. Neither shows a photo on the page.

const BUCKET = 'event-gallery'
const PHOTO_KEY = ['hod', 'match-photos']

export function useMatchPhotosQuery(matchId) {
  return useQuery({
    queryKey: [...PHOTO_KEY, matchId ?? 'none'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_match_photos')
        .select('*')
        .eq('match_id', matchId)
        .order('sort', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(matchId),
  })
}

export async function uploadMatchPhoto(matchId, file) {
  if (!file?.type?.startsWith('image/')) throw new Error('Please choose an image file.')
  if (file.size > 10 * 1024 * 1024) throw new Error('Image must be smaller than 10MB.')
  const name = String(file.name || 'photo').replace(/[^a-zA-Z0-9._-]+/g, '-')
  const path = `hod/${matchId}/${Date.now()}-${name}`
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file)
  if (uploadError) throw uploadError
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  const { data: row, error } = await supabase
    .from('hod_match_photos')
    .insert({ match_id: matchId, image_url: data.publicUrl })
    .select()
  if (error) throw error
  return (row ?? [])[0] ?? null
}

export async function deleteMatchPhoto(photo) {
  // The row is the record; the file is a copy of it. A failed storage delete leaves an orphan the bucket
  // sweep can find, while a failed row delete would leave a broken tile on the page.
  const path = String(photo.image_url || '').split(`/${BUCKET}/`)[1]
  if (path) await supabase.storage.from(BUCKET).remove([decodeURIComponent(path)])
  const { error } = await supabase.from('hod_match_photos').delete().eq('id', photo.id)
  if (error) throw error
}

function usePhotoMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PHOTO_KEY })
      queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY })
    },
  })
}

export function useUploadMatchPhotoMutation() {
  return usePhotoMutation(({ matchId, file }) => uploadMatchPhoto(matchId, file))
}

export const useDeleteMatchPhotoMutation = () => usePhotoMutation(deleteMatchPhoto)
