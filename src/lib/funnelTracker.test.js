import { describe, expect, it } from 'vitest'
import { createFunnelTracker, FUNNEL_EVENTS } from './funnelTracker'

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    map,
  }
}

function fakeClient() {
  const calls = []
  return {
    calls,
    rpc: (name, args) => {
      calls.push({ name, args })
      return Promise.resolve({ error: null })
    },
  }
}

const NAV = { doNotTrack: '0', globalPrivacyControl: false }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

describe('trackFunnel', () => {
  it('sends one of the seven events with a visitor id and no identity of its own', () => {
    const client = fakeClient()
    const storage = fakeStorage()
    const track = createFunnelTracker({ client, storage, nav: NAV })
    track('outlines_open', { page: '/outlines/3/1/CSC301' })

    expect(client.calls).toHaveLength(1)
    expect(client.calls[0].name).toBe('record_funnel_event')
    expect(client.calls[0].args.p_event).toBe('outlines_open')
    expect(client.calls[0].args.p_props).toEqual({ page: '/outlines/3/1/CSC301' })
    expect(client.calls[0].args.p_visitor).toMatch(UUID)
  })

  it('counts hub_view once per session', () => {
    const client = fakeClient()
    const storage = fakeStorage()
    const track = createFunnelTracker({ client, storage, nav: NAV })
    track('hub_view')
    track('hub_view')
    track('hub_view')
    expect(client.calls).toHaveLength(1)
  })

  it('still counts the other events every time they happen', () => {
    const client = fakeClient()
    const track = createFunnelTracker({ client, storage: fakeStorage(), nav: NAV })
    track('quiz_join')
    track('quiz_join')
    expect(client.calls).toHaveLength(2)
  })

  it('drops an event that is not in the seven', () => {
    const client = fakeClient()
    const track = createFunnelTracker({ client, storage: fakeStorage(), nav: NAV })
    track('purchase_made')
    expect(client.calls).toHaveLength(0)
    expect(FUNNEL_EVENTS).not.toContain('purchase_made')
  })

  it('respects a do-not-track or global-privacy-control signal', () => {
    const client = fakeClient()
    const storage = fakeStorage()
    createFunnelTracker({ client, storage, nav: { doNotTrack: '1' } })('outlines_open')
    createFunnelTracker({ client, storage, nav: { globalPrivacyControl: true } })('outlines_open')
    expect(client.calls).toHaveLength(0)
  })

  it('never throws when storage is disabled or the request fails', () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const failing = { rpc: () => Promise.reject(new Error('offline')) }
    const track = createFunnelTracker({ client: failing, storage: throwingStorage, nav: NAV })
    expect(() => track('cbt_submit')).not.toThrow()
    expect(() => track('hub_view')).not.toThrow()
  })

  it('reuses one visitor id for every event in the session', () => {
    const client = fakeClient()
    const storage = fakeStorage()
    const track = createFunnelTracker({ client, storage, nav: NAV })
    track('quiz_join')
    track('quiz_complete')
    expect(client.calls[0].args.p_visitor).toBe(client.calls[1].args.p_visitor)
  })
})
