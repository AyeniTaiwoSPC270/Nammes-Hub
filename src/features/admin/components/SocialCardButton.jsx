import { useState } from 'react'
import { fetchStorySocial } from '../../../data/storySocial'
import { saveCardBlob } from '../../../lib/shareCard'
import { useToast } from '../../../lib/ToastContext'

/** Downloads the tall picture for Instagram or WhatsApp. It reads the saved row, so unsaved edits are not on it. */
export default function SocialCardButton({ type, row }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      saveCardBlob(await fetchStorySocial(type, row.id), `${row.slug}-social-card.jpg`)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className="text-sm font-semibold text-ink-900 disabled:opacity-60" disabled={busy} onClick={download}>
      {busy ? 'Making card…' : 'Social card'}
    </button>
  )
}
