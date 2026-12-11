import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import Toast from '../components/ui/Toast'
import { registerErrorReporter } from './friendlyError'

const ToastContext = createContext(undefined)
let nextId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef({})

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    clearTimeout(timers.current[id])
    delete timers.current[id]
  }, [])

  const push = useCallback((tone, message, options = {}) => {
    const { actionLabel, onAction, sticky = false, duration } = options
    const id = ++nextId
    setToasts((prev) => [...prev, { id, tone, message, actionLabel, onAction }])
    // `duration` is for a sticky toast that still has to go away — undo needs the window to close on
    // its own, and a plain sticky toast would sit there until the reader pressed something.
    if (duration) {
      timers.current[id] = setTimeout(() => dismiss(id), duration)
    } else if (!sticky) {
      timers.current[id] = setTimeout(() => dismiss(id), 4000)
    }
  }, [dismiss])

  const error = useCallback((message) => push('danger', message), [push])
  // Memoised because consumers put the whole api in an effect's dependency list. A fresh object on
  // every render re-ran ServiceWorkerUpdater's effect, which re-registered the service worker, which
  // fired onNeedRefresh again -- one more sticky toast per render, until the screen was covered.
  const value = useMemo(
    () => ({
      success: (message) => push('success', message),
      error,
      info: (message, options) => push('info', message, options),
    }),
    [push, error],
  )

  // queryClient lives outside React, so it reports failures through this registration. Cleared on
  // unmount so a stale closure cannot toast into an unmounted tree.
  useEffect(() => {
    registerErrorReporter(error)
    return () => registerErrorReporter(null)
  }, [error])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:top-auto sm:bottom-4 sm:right-4 sm:items-end sm:px-0">
        {toasts.map((t) => (
          <Toast key={t.id} tone={t.tone} actionLabel={t.actionLabel} onAction={t.onAction} onDismiss={() => dismiss(t.id)}>
            {t.message}
          </Toast>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}
