import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

const column = (type) => (type === 'spotlight' ? 'spotlight_id' : 'post_id')

export function useCommentsQuery(type, id, userId) {
  return useQuery({
    // The viewer is part of the key: what `mine` and hidden rows say depends on who is asking.
    queryKey: ['story_comments', type, id, userId ?? 'anon'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('story_comment_list', { p_type: type, p_id: id })
      if (error) throw error
      return data
    },
  })
}

export function useCommentMutations(type, id) {
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: ['story_comments', type, id] })
  const run = async (query) => {
    const { error } = await query
    if (error) throw error
  }
  return {
    add: useMutation({ mutationFn: (body) => run(supabase.from('story_comments').insert({ [column(type)]: id, body })), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (commentId) => run(supabase.from('story_comments').delete().eq('id', commentId)), onSuccess: refresh }),
    setHidden: useMutation({
      mutationFn: ({ commentId, hidden }) => run(supabase.from('story_comments').update({ hidden }).eq('id', commentId)),
      onSuccess: refresh,
    }),
  }
}

export function useCheers(type, id, userId) {
  const client = useQueryClient()
  const count = useQuery({
    queryKey: ['story_cheers', type, id, 'count'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('story_cheer_count', { p_type: type, p_id: id })
      if (error) throw error
      return Number(data)
    },
  })
  const mine = useQuery({
    queryKey: ['story_cheers', type, id, userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('story_cheers').select('id').eq(column(type), id).eq('user_id', userId).maybeSingle()
      if (error) throw error
      return Boolean(data)
    },
    enabled: Boolean(userId),
  })
  const toggle = useMutation({
    mutationFn: async () => {
      const { error } = mine.data
        ? await supabase.from('story_cheers').delete().eq(column(type), id).eq('user_id', userId)
        : await supabase.from('story_cheers').insert({ [column(type)]: id })
      if (error) throw error
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['story_cheers', type, id] }),
  })
  return { count: count.data ?? 0, cheered: Boolean(mine.data), toggle }
}

export function useFollow(channel, userId) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['story_follows', channel, userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('story_follows').select('id').eq('channel', channel).eq('user_id', userId).maybeSingle()
      if (error) throw error
      return Boolean(data)
    },
    enabled: Boolean(userId),
  })
  const toggle = useMutation({
    mutationFn: async () => {
      const { error } = query.data
        ? await supabase.from('story_follows').delete().eq('channel', channel).eq('user_id', userId)
        : await supabase.from('story_follows').insert({ channel })
      if (error) throw error
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['story_follows', channel, userId] }),
  })
  return { following: Boolean(query.data), toggle }
}

export async function unsubscribeStory(token) {
  const { data, error } = await supabase.rpc('story_unsubscribe', { p_token: token })
  if (error) throw error
  return data === true
}

export async function sendSubmission(row) {
  const { error } = await supabase.from('spotlight_submissions').insert(row)
  if (error) throw error
}

export function useSubmissionsQuery() {
  return useQuery({
    queryKey: ['spotlight_submissions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('spotlight_submissions')
        .select('id, type, kind, name, headline, level_or_year, message, photo_url, links, status, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export async function setSubmissionStatus(id, status) {
  const { data, error } = await supabase.from('spotlight_submissions').update({ status }).eq('id', id).select('id')
  if (error) throw error
  if (!data?.length) throw new Error('No changes were saved. Check your two-factor verification.')
}
