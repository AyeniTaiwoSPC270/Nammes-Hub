import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Keyboard containment for a dialog. The dialogs in this app already set `role="dialog"`,
 * `aria-modal` and a label; what they were missing was a trap (Tab used to walk out into the page
 * behind the scrim) and returning focus to whoever opened them.
 *
 * `onClose` is read through a ref so an inline arrow does not re-run the effect on every render and
 * bounce focus back to the first control mid-typing.
 */
export function useDialogFocus(panelRef, onClose) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return undefined
    const opener = document.activeElement

    const focusable = () =>
      Array.from(panel.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement)

    if (!panel.contains(document.activeElement)) (focusable()[0] || panel).focus?.()

    function handleKeyDown(event) {
      if (event.key === 'Escape' && closeRef.current) {
        event.stopPropagation()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusable()
      if (items.length === 0) {
        event.preventDefault()
        panel.focus?.()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [panelRef])
}
