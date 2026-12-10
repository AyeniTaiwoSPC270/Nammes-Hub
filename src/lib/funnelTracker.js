import { supabase } from './supabaseClient'
import { optedOutOfTracking, readVisitor } from './pageViewTracker'

// The seven moments the funnel measures. The list is repeated in the SQL function because that is the
// real boundary; this copy only stops a pointless request.
export const FUNNEL_EVENTS = [
  'hub_view',
  'outlines_open',
  'cgpa_calculate',
  'quiz_join',
  'quiz_complete',
  'cbt_submit',
  'award_vote',
]

// One hub_view per session. A reload is not another visit, and the identity is already per-tab, so
// sessionStorage is the right shelf for it -- the same argument pageViewTracker makes.
const HUB_VIEW_KEY = 'nammes-funnel-hub-view'

/**
 * Fire-and-forget analytics.
 *
 * Never throws, never awaits, never awaited by a caller: a failed beacon must not become a page
 * error, and an analytics call may not hold up a join, a submit or a vote. `props` goes to a
 * security-definer function that keeps only `page`; passing more is harmless and pointless.
 */
export function createFunnelTracker({ client, storage, nav } = {}) {
  return function track(event, props = {}) {
    try {
      if (!FUNNEL_EVENTS.includes(event)) return
      const navigatorRef = nav ?? (typeof navigator === 'undefined' ? null : navigator)
      if (optedOutOfTracking(navigatorRef)) return

      const store = storage ?? (typeof sessionStorage === 'undefined' ? null : sessionStorage)
      if (event === 'hub_view') {
        try {
          if (store?.getItem(HUB_VIEW_KEY)) return
          store?.setItem(HUB_VIEW_KEY, '1')
        } catch {
          // A storage that throws is a storage that cannot dedupe; the event still counts once.
        }
      }

      const visitor = readVisitor(store)
      const request = client?.rpc('record_funnel_event', {
        p_event: event,
        p_props: props,
        p_visitor: visitor,
      })
      // supabase-js returns a thenable; a mock may return nothing at all.
      request?.catch?.(() => {})
    } catch {
      // Analytics must never break the page it is measuring.
    }
  }
}

export const trackFunnel = createFunnelTracker({ client: supabase })
