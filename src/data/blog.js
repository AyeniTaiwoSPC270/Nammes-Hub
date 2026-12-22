import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { uniqueSlug } from '../../api/_lib/storyRules.js'

export const POST_COLUMNS =
  'id, slug, title, summary, cover_url, body, tags, author_id, author_name, status, reject_reason, published_at, email_followers, created_at, updated_at'
const CARD_COLUMNS = 'id, slug, title, summary, cover_url, tags, author_name, published_at'

export function usePublishedPostsQuery({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['blog_posts', 'published'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blog_posts')
        .select(CARD_COLUMNS)
        .eq('status', 'published')
        .order('published_at', { ascending: false })
      if (error) throw error
      return data
    },
    enabled,
  })
}

export function usePostQuery(slug) {
  return useQuery({
    queryKey: ['blog_posts', 'slug', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('blog_posts').select(POST_COLUMNS).eq('slug', slug).maybeSingle()
      if (error) throw error
      return data
    },
    enabled: Boolean(slug),
  })
}

/** Every post the caller may see; pass an author id for the writer's own list. */
export function useManagedPostsQuery(authorId) {
  return useQuery({
    queryKey: ['blog_posts', 'managed', authorId ?? 'all'],
    queryFn: async () => {
      let query = supabase.from('blog_posts').select(POST_COLUMNS).order('updated_at', { ascending: false })
      if (authorId) query = query.eq('author_id', authorId)
      const { data, error } = await query
      if (error) throw error
      return data
    },
  })
}

const NO_CHANGE = 'No changes were saved. Your account may not have permission to edit this post.'

/** A new slug carries a short random tail, because a writer cannot see other people's drafts to avoid them. */
export async function savePost(row, { id } = {}) {
  const query = id
    ? supabase.from('blog_posts').update(row).eq('id', id)
    : supabase.from('blog_posts').insert({ ...row, slug: `${uniqueSlug(row.title)}-${Math.random().toString(36).slice(2, 6)}` })
  const { data, error } = await query.select('id, slug')
  if (error) throw error
  if (!data?.length) throw new Error(NO_CHANGE)
  return data[0]
}

export async function deletePost(id) {
  const { data, error } = await supabase.from('blog_posts').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data?.length) throw new Error(NO_CHANGE)
}

export function useIsBlogWriterQuery(userId) {
  return useQuery({
    queryKey: ['blog_writers', 'mine', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('blog_writers').select('user_id').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return Boolean(data)
    },
    enabled: Boolean(userId),
  })
}

export function useBlogWritersQuery() {
  return useQuery({
    queryKey: ['blog_writers', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_blog_writers')
      if (error) throw error
      return data
    },
  })
}

export async function inviteBlogWriter(email) {
  const { error } = await supabase.rpc('invite_blog_writer', { p_email: email })
  if (error) throw error
}

export async function removeBlogWriter(userId) {
  const { error } = await supabase.from('blog_writers').delete().eq('user_id', userId)
  if (error) throw error
}
