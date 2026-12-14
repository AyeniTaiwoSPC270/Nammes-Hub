import { afterEach, describe, expect, it, vi } from 'vitest'
import { forceFreshLoad, isStaleChunkError, recoverFromStaleBuild } from './appUpdate'

// The in-flight flag is module state, so a test that needs a clean one loads a fresh copy of the module.
async function freshAppUpdate() {
  vi.resetModules()
  return import('./appUpdate')
}

describe('isStaleChunkError', () => {
  it('recognises the message every browser produces for a deleted build asset', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/a.js'))).toBe(true)
    expect(isStaleChunkError(new Error('error loading dynamically imported module'))).toBe(true)
    expect(isStaleChunkError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isStaleChunkError(new Error('ChunkLoadError: Loading chunk 42 failed.'))).toBe(true)
  })

  it('leaves a code error alone, so it is not reloaded away', () => {
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'title')"))).toBe(false)
    expect(isStaleChunkError(new Error('Minified React error #31'))).toBe(false)
    expect(isStaleChunkError(null)).toBe(false)
  })
})

describe('forceFreshLoad', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('drops the registrations and the caches before reloading, or the reload lands on the same shell', async () => {
    const unregister = vi.fn().mockResolvedValue(true)
    const remove = vi.fn().mockResolvedValue(true)
    const win = fakeWindow()
    win.navigator = { serviceWorker: { getRegistrations: async () => [{ unregister }] } }
    win.caches = { keys: async () => ['app-assets', 'workbox-precache'], delete: remove }
    vi.stubGlobal('window', win)

    await forceFreshLoad()

    expect(unregister).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(2)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })

  it('does not wait on a browser that will not let go of the registration', async () => {
    const win = fakeWindow()
    win.navigator = { serviceWorker: { getRegistrations: () => new Promise(() => {}) } }
    win.setTimeout = (fn) => {
      fn()
      return 0
    }
    vi.stubGlobal('window', win)

    await forceFreshLoad()

    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })

  it('still reloads when the browser refuses to unregister or to open a cache', async () => {
    const win = fakeWindow()
    win.navigator = {
      serviceWorker: {
        getRegistrations: async () => [{ unregister: () => Promise.reject(new Error('denied')) }],
      },
    }
    win.caches = { keys: () => Promise.reject(new Error('no storage')) }
    vi.stubGlobal('window', win)

    await forceFreshLoad()

    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })
})

describe('recoverFromStaleBuild', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reloads once, and every later call in the same failure is told the reload is on its way', async () => {
    const { recoverFromStaleBuild: recover, isRecoveringFromStaleBuild } = await freshAppUpdate()
    const win = fakeWindow()
    vi.stubGlobal('window', win)

    expect(isRecoveringFromStaleBuild()).toBe(false)
    expect(recover()).toBe(true)
    await vi.waitFor(() => expect(win.location.reload).toHaveBeenCalledTimes(1))

    // lazyRetry and the error boundary call in after the preload handler. Returning false here is what
    // made the boundary flash "Couldn't load this" during the reload.
    expect(recover()).toBe(true)
    expect(isRecoveringFromStaleBuild()).toBe(true)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })

  it('refuses a second reload inside the cooldown on a fresh page, so a broken chunk cannot loop', async () => {
    const { recoverFromStaleBuild: recover } = await freshAppUpdate()
    const win = fakeWindow()
    vi.stubGlobal('window', win)
    win.sessionStorage.setItem('nammes-stale-build-reload', String(Date.now()))

    expect(recover()).toBe(false)
    expect(win.location.reload).not.toHaveBeenCalled()
  })

  it('never reloads a live game, where the reload would end every answer', async () => {
    const win = fakeWindow('/play')
    vi.stubGlobal('window', win)

    expect(recoverFromStaleBuild()).toBe(false)
    expect(win.location.reload).not.toHaveBeenCalled()
  })

  it('does nothing on the server, where there is no tab to reload', () => {
    expect(recoverFromStaleBuild()).toBe(false)
  })
})

function fakeWindow(pathname = '/opportunities') {
  const store = new Map()
  return {
    location: { pathname, reload: vi.fn() },
    sessionStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
    // The cleanup is what forceFreshLoad waits on; a timer that never fires keeps the race honest.
    setTimeout: () => 0,
  }
}
