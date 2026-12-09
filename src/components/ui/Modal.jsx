import { useRef } from 'react'
import { useDialogFocus } from '../../lib/useDialogFocus'

/**
 * A dialog shell for new screens. The existing dialogs keep their own markup and consume
 * `useDialogFocus` directly, because rewriting ten of them would change how they look for a
 * keyboard-only benefit that the hook already gives them.
 */
export default function Modal({
  labelledBy,
  labelledby,
  label,
  onClose,
  children,
  className = '',
  panelClassName = '',
}) {
  const panelRef = useRef(null)
  useDialogFocus(panelRef, onClose)

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 ${className}`}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy || labelledby}
        aria-label={label}
        tabIndex={-1}
        className={`relative w-full max-w-md rounded-lg bg-surface p-6 shadow-md outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  )
}
