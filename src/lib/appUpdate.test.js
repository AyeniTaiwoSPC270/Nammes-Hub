import { afterEach, describe, expect, it, vi } from 'vitest'
import { isStaleChunkError, recoverFromStaleBuild, setServiceWorkerUpdate } from './appUpdate'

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

describe('recoverFromStaleBuild', () => {
  const originalPath = '/opportunities'

  function fakeWindow(pathname = originalPath) {
    const store = new Map()
    return {
      location: { pathname, reload: vi.fn() },
      sessionStorage: {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, value),
      },
      setTimeout: (fn) => fn(),
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    setServiceWorkerUpdate(null)
  })

  it('reloads once, then refuses inside the cooldown so a broken chunk cannot loop', () => {
    const win = fakeWindow()
    vi.stubGlobal('window', win)

    expect(recoverFromStaleBuild()).toBe(true)
    expect(win.location.reload).toHaveBeenCalledTimes(1)

    expect(recoverFromStaleBuild()).toBe(false)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })

  it('never reloads a live game, where the reload would end every answer', () => {
    const win = fakeWindow('/play')
    vi.stubGlobal('window', win)

    expect(recoverFromStaleBuild()).toBe(false)
    expect(win.location.reload).not.toHaveBeenCalled()
  })

  it('applies a waiting service worker before the fallback reload', () => {
    const win = fakeWindow()
    vi.stubGlobal('window', win)
    const applyUpdate = vi.fn()
    setServiceWorkerUpdate(applyUpdate)

    expect(recoverFromStaleBuild()).toBe(true)
    expect(applyUpdate).toHaveBeenCalledTimes(1)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing on the server, where there is no tab to reload', () => {
    expect(recoverFromStaleBuild()).toBe(false)
  })
})
