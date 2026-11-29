import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

// Match comments. Reads go through `hod_match_comments`, a security-definer function that resolves the
// author's name from `profiles`; `profiles` is own-row-only under RLS, so a browser join would be refused.
//
// Writes go straight to the table, not through the public submission endpoint: only a signed-in student can
// write, and the row's `user_id` defaults to `auth.uid()` in the database rather than being claimed by the
// client.

const COMMENT_KEY = ['hod', 'comments']

export function useMatchCommentsQuery(matchId) {
  return useQuery({
    queryKey: [...COMMENT_KEY, matchId ?? 'none'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('hod_match_comments', { p_match: matchId })
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(matchId),
  })
}

export async function addMatchComment({ matchId, body }) {
  const text = String(body || '').trim()
  if (text.length < 1) throw new Error('Write something first.')
  if (text.length > 500) throw new Error('Keep a comment under 500 characters.')
  const { data, error } = await supabase.from('hod_comments').insert({ match_id: matchId, body: text }).select('id')
  if (error) throw error
  return (data ?? [])[0] ?? null
}

export async function deleteMatchComment(id) {
  const { data, error } = await supabase.from('hod_comments').delete().eq('id', id).select('id')
  if (error) throw error
  return (data ?? [])[0] ?? null
}

/** The moderator's view: every comment on the edition's fixtures, hidden ones included. */
export function useAdminCommentsQuery(matchIds) {
  const ids = [...new Set(matchIds ?? [])].sort()
  return useQuery({
    queryKey: [...COMMENT_KEY, 'admin', ids.join(',') || 'none'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_comments')
        .select('*')
        .in('match_id', ids)
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data ?? []
    },
    enabled: ids.length > 0,
  })
}

export async function setCommentHidden(id, hidden) {
  const { data, error } = await supabase.from('hod_comments').update({ hidden: Boolean(hidden) }).eq('id', id).select()
  if (error) throw error
  return (data ?? [])[0] ?? null
}

function useCommentMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: COMMENT_KEY }),
  })
}

export const useAddCommentMutation = () => useCommentMutation(addMatchComment)
export const useDeleteCommentMutation = () => useCommentMutation(deleteMatchComment)
export const useSetCommentHiddenMutation = () => useCommentMutation(({ id, hidden }) => setCommentHidden(id, hidden))
