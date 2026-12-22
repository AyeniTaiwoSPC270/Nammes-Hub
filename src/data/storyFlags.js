import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

// Spotlight and Blog are dark launched: seeded off, so unlike the other switches these wait for the row to
// say yes. `ready` lets a page tell "still asking" from "off" and not flash a closed notice.
export function useStoryFlag(key) {
  const { data, isLoading } = useQuery({
    queryKey: ['feature_flags', key],
    queryFn: async () => {
      const { data: row, error } = await supabase.from('feature_flags').select('enabled').eq('key', key).maybeSingle()
      // An unreadable table must not hide a page the owner has switched on.
      if (error) return true
      return row?.enabled ?? false
    },
    staleTime: 30_000,
  })
  return { enabled: data === true, ready: !isLoading }
}
