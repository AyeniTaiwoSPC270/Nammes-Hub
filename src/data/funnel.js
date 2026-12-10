import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { todayDayKey } from '../lib/analytics'

// Weekly engaged students is the North Star, so the window is seven days and is not the dashboard's
// range picker: a funnel read over "all time" answers nothing.
const WINDOW_DAYS = 7

function shiftDay(dayKey, days) {
  const [year, month, day] = dayKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The last seven Lagos days, as day keys the RPC takes as dates. */
export function lastSevenDays(now = new Date()) {
  const to = todayDayKey(now)
  return { from: shiftDay(to, -(WINDOW_DAYS - 1)), to }
}

export async function fetchFunnelSummary(range) {
  const { data, error } = await supabase.rpc('funnel_summary', { p_from: range.from, p_to: range.to })
  if (error) throw error
  return data ?? {}
}

export function useFunnelSummaryQuery({ enabled = true } = {}) {
  const range = lastSevenDays()
  return useQuery({
    queryKey: ['admin', 'funnel', range.from, range.to],
    queryFn: () => fetchFunnelSummary(range),
    enabled,
    staleTime: 5 * 60_000,
    // The function answers '{}' without a migration or without admin rights; that is a card saying
    // nothing yet, not an error worth a retry loop.
    retry: false,
  })
}
