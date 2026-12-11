import { useQuery } from '@tanstack/react-query'
import { fetchTable } from '../lib/supabaseQueries'
import { supabase } from '../lib/supabaseClient'
import { isOpen, opportunityPath, todayKey } from '../../api/_lib/opportunityDeadline.js'

export function fetchOpportunities() {
  return fetchTable('opportunities')
}

export function useOpportunitiesQuery() {
  return useQuery({ queryKey: ['opportunities'], queryFn: fetchOpportunities })
}

export function getOpportunities(list) {
  return [...list].sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
}

/**
 * The public list: open listings only, soonest deadline first.
 *
 * Filtered in the browser rather than in the query because the same rows feed the admin screen from
 * the same cache, and an expired row has to stay editable there. `today` is a Lagos day key, so a
 * listing on its deadline date is still open until Lagos passes midnight.
 */
export function getOpenOpportunities(list, today = todayKey()) {
  return getOpportunities(list).filter((item) => isOpen(item.deadline, today))
}

export function getOpportunity(list, id) {
  if (!id) return null
  return (list ?? []).find((item) => String(item.id) === String(id)) ?? null
}

/**
 * The `opportunities_share` kill switch, as a plain boolean.
 *
 * Same shape as `useNewsShareFlag`: its own per-key query because it decides what an anonymous
 * visitor sees, and `feature_flags` grants select to anon. True until the row says otherwise, so a
 * failed read never hides the control permanently.
 */
export function useOpportunitiesShareFlag() {
  const { data } = useQuery({
    queryKey: ['feature_flags', 'opportunities_share'],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('feature_flags')
        .select('enabled')
        .eq('key', 'opportunities_share')
        .maybeSingle()
      if (error) return true
      return row?.enabled ?? true
    },
  })
  return data ?? true
}

export { opportunityPath }
