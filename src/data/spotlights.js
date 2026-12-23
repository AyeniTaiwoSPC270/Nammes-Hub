import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { uniqueSlug } from '../../api/_lib/storyRules.js'

export const SPOTLIGHT_COLUMNS =
  'id, slug, kind, name, headline, page_title, level_or_year, photo_url, bio, story, qa, achievements, links, status, published_at, email_followers, related_post_id, created_at'
// Without related_post_id, which only exists once the blog migration has run.
const CARD_COLUMNS = 'id, slug, kind, name, headline, level_or_year, photo_url, bio, status, published_at'

export async function fetchPublishedSpotlights(limit) {
  let query = supabase.from('spotlights').select(CARD_COLUMNS).eq('status', 'published').order('published_at', { ascending: false })
  if (limit) query = query.limit(limit)
  const { data, error } = await query
  if (error) throw error
  return data
}

export function usePublishedSpotlightsQuery({ limit, enabled = true } = {}) {
  return useQuery({ queryKey: ['spotlights', 'published', limit ?? 'all'], queryFn: () => fetchPublishedSpotlights(limit), enabled })
}

export function useSpotlightQuery(slug) {
  return useQuery({
    queryKey: ['spotlights', 'slug', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('spotlights').select(SPOTLIGHT_COLUMNS).eq('slug', slug).maybeSingle()
      if (error) throw error
      return data
    },
    enabled: Boolean(slug),
  })
}

export function useAllSpotlightsQuery() {
  return useQuery({
    queryKey: ['spotlights', 'admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('spotlights').select(SPOTLIGHT_COLUMNS).order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

const NO_CHANGE = 'No changes were saved. Check you are signed in as an admin with two-factor verification.'

export async function saveSpotlight(row, { id, taken = [] } = {}) {
  const query = id
    ? supabase.from('spotlights').update(row).eq('id', id)
    : supabase.from('spotlights').insert({ ...row, slug: uniqueSlug(row.name, taken) })
  const { data, error } = await query.select('id, slug')
  if (error) throw error
  if (!data?.length) throw new Error(NO_CHANGE)
  return data[0]
}

export async function deleteSpotlight(id) {
  const { data, error } = await supabase.from('spotlights').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data?.length) throw new Error(NO_CHANGE)
}
