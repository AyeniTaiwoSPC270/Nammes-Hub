// The two streams the edition bundle does not carry: every match event (who scored, who was booked) and
// the curated awards. Events belong to a match, not an edition, so they are read by match id — the same
// shape `useMatchEventsQuery` uses for one match, widened to the whole edition.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { HOD_QUERY_KEY } from './hod'

export const HOD_AWARDS_KEY = ['hod', 'awards']

export function useEditionEventsQuery(matchIds = []) {
  const ids = [...new Set(matchIds.filter(Boolean))].sort()
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'events', ids],
    queryFn: async () => {
      if (ids.length === 0) return []
      const { data, error } = await supabase
        .from('hod_match_events')
        .select('*')
        .in('match_id', ids)
        .order('minute', { ascending: true, nullsFirst: true })
      if (error) throw error
      return data ?? []
    },
    enabled: ids.length > 0,
  })
}

export function useHodAwardsQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_AWARDS_KEY, editionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_awards')
        .select('*')
        .eq('edition_id', editionId)
        .order('sort', { ascending: true })
        .order('title', { ascending: true })
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(editionId),
  })
}

async function unwrap(promise, noun) {
  const { data, error } = await promise
  if (error) throw error
  if (!data || (Array.isArray(data) && data.length === 0)) {
    throw new Error(`No changes were saved — your account may not have admin access to change ${noun}.`)
  }
  return data
}

export async function saveAward(fields) {
  const row = {
    id: fields.id,
    edition_id: fields.edition_id,
    sport_id: fields.sport_id || null,
    player_id: fields.player_id || null,
    team_id: fields.team_id || null,
    title: String(fields.title || '').trim(),
    awardee: fields.awardee ? String(fields.awardee).trim().slice(0, 80) : null,
    citation: fields.citation ? String(fields.citation).trim().slice(0, 300) : null,
    photo_url: fields.photo_url ? String(fields.photo_url).trim() : null,
    sort: Number(fields.sort) || 0,
  }
  const rows = await unwrap(
    supabase.from('hod_awards').upsert(row).select(),
    'an award',
  )
  return rows[0]
}

export async function deleteAward(id) {
  await unwrap(supabase.from('hod_awards').delete().eq('id', id).select(), 'this award')
}

export function useHodAwardMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: HOD_AWARDS_KEY })
    },
  })
}
