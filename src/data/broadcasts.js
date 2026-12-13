import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'

export async function fetchBroadcastHistory() {
  const { data, error } = await supabase
    .from('broadcasts')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export function useBroadcastHistoryQuery() {
  return useQuery({ queryKey: ['broadcasts', 'history'], queryFn: fetchBroadcastHistory })
}
