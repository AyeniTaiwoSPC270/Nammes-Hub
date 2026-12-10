import { useQuery } from '@tanstack/react-query'

/** Shortest term the server accepts; anything less is a useless read. */
export const MIN_SEARCH_TERM = 2

export async function fetchPublicSearch(term, { signal } = {}) {
  const response = await fetch(`/api/system?action=search&q=${encodeURIComponent(term)}`, { signal })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload?.error || 'Search is unavailable right now.')
  return payload
}

/**
 * The palette's results. Keyed by the term, so a keystroke starts a new request and React Query
 * cancels the one it replaced; the 30 s stale time keeps a backspace from re-asking the server.
 */
export function usePublicSearch(term) {
  const trimmed = term.trim()
  return useQuery({
    queryKey: ['public-search', trimmed],
    queryFn: ({ signal }) => fetchPublicSearch(trimmed, { signal }),
    enabled: trimmed.length >= MIN_SEARCH_TERM,
    staleTime: 30_000,
    retry: false,
  })
}
