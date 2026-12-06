import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

// A kill switch is one boolean. It must fail OPEN: if the flag table cannot be read, the feature stays
// available. A switch whose job is to turn something off must never hold a page hostage while a query
// fails, which is the same rule useReportsFlag (src/data/reports.js) and useCalendarFlag
// (src/data/calendar.js) already follow.
export const resolveFlag = (row, defaultValue = true) => row?.enabled ?? defaultValue

export function useFeatureFlag(key, { defaultValue = true } = {}) {
  const { data } = useQuery({
    queryKey: ['feature_flags', key],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('feature_flags')
        .select('enabled')
        .eq('key', key)
        .maybeSingle()
      if (error) return defaultValue
      return resolveFlag(row, defaultValue)
    },
    // Short enough that an owner flipping a switch is seen while the incident is happening.
    staleTime: 30_000,
  })
  return data ?? defaultValue
}
