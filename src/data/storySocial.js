import { supabase } from '../lib/supabaseClient'

/** The social media picture for one spotlight or post, drafts included. Admin only; the server checks again. */
export async function fetchStorySocial(type, id) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Sign in again to continue.')
  const response = await fetch('/api/story-social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ type, id }),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.error || 'Could not make the social card. Try again.')
  }
  return response.blob()
}
