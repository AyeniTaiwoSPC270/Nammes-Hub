import { supabase } from '../lib/supabaseClient'

// Record search, as the admin palette needs it: one request, results already shaped for display.
export async function fetchAdminSearch(term, { signal } = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in again to search.')

  const response = await fetch(`/api/admin-search?q=${encodeURIComponent(term)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload?.error || 'Search is unavailable right now.')
  return payload.results ?? []
}
