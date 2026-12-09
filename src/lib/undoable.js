/**
 * One undo path for a deletion that can genuinely be put back.
 *
 * `perform` must finish the removal first; only then is the Undo toast shown, so the button never
 * offers to undo something that did not happen. The toast closes itself after `timeoutMs` (the plan's
 * 8 seconds), and a second press after the first one settled is ignored rather than deleting or
 * restoring twice.
 *
 * A hard delete with no way to re-create the row (user deletion, a broadcast send, a locked quiz)
 * must not use this. Those keep the typed-confirm pattern.
 */
export async function runUndoable({ toast, message, perform, undo, timeoutMs = 8000 }) {
  await perform()

  let settled = false
  toast.info(message, {
    actionLabel: 'Undo',
    sticky: true,
    duration: timeoutMs,
    onAction: async () => {
      if (settled) return
      settled = true
      try {
        await undo()
        toast.success('Restored.')
      } catch (err) {
        // Letting the write fail silently would leave the reader believing the row came back.
        settled = false
        toast.error(err?.message || "That couldn't be restored. Try again.")
      }
    },
  })
}
