import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Open state for the ⌘K palette, plus the shortcut itself.
 *
 * The listener lives on the document rather than a wrapper so the shortcut works with the caret
 * inside a form field, and the element that had focus is remembered so closing the palette puts it
 * back rather than dropping the user at the top of the page.
 */
export function useCommandPalette() {
  const [open, setOpen] = useState(false)
  const restoreTo = useRef(null)

  const openPalette = useCallback(() => {
    restoreTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOpen(true)
  }, [])

  const closePalette = useCallback(() => {
    setOpen(false)
    restoreTo.current?.focus?.()
    restoreTo.current = null
  }, [])

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((current) => {
          if (current) {
            restoreTo.current?.focus?.()
            restoreTo.current = null
            return false
          }
          restoreTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          return true
        })
        return
      }
      if (event.key === 'Escape') {
        setOpen(false)
        restoreTo.current?.focus?.()
        restoreTo.current = null
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return { open, openPalette, closePalette }
}
