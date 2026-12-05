import { useState } from 'react'
import { formatNaira } from '../../../api/_lib/merchRules'
import { merchSharePath } from '../../data/merch'
import { useToast } from '../../lib/ToastContext'
import Button from '../ui/Button'

/**
 * Share one merch item.
 *
 * The picture matters more than the link here: most of these shares go into a WhatsApp group, and
 * a group message with a card gets read where a bare URL does not. So the button fetches the same
 * PNG the link preview uses and hands it to the share sheet as a file. Where the browser cannot
 * share files — desktop Chrome, Firefox — it falls back to the text-and-link sheet, and then to
 * copying the link, which is the one thing every device can do.
 *
 * A cancelled share sheet throws AbortError and must do nothing: falling through to "Link copied"
 * would tell the student their share went somewhere it did not.
 *
 * No user check: the link is public whenever the item is, so a signed-out visitor can pass it on.
 */
export default function ShareMerchItem({ item }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const path = merchSharePath(item.id)
  const cardUrl = `/api/merch-share-card?id=${encodeURIComponent(item.id)}`
  const name = item.name ?? 'merch'
  const text = `${name} — ${formatNaira(item.price_ngn)}`
  const absolute = () => new URL(path, window.location.origin).toString()

  async function cardFile() {
    try {
      const response = await fetch(cardUrl)
      if (!response.ok) return null
      const blob = await response.blob()
      if (typeof File !== 'function') return null
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
      return new File([blob], `${slug || 'merch'}.png`, { type: 'image/png' })
    } catch {
      return null
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(absolute())
    toast.success('Link copied. Paste it wherever you want to share it.')
  }

  async function share() {
    if (busy) return
    setBusy(true)
    try {
      const file = await cardFile()
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name, text, url: absolute() })
        return
      }
      if (navigator.share) {
        await navigator.share({ title: name, text, url: absolute() })
        return
      }
      await copyLink()
    } catch (error) {
      if (error?.name === 'AbortError') return
      // A browser can refuse both the share and the clipboard (permissions, insecure context).
      try {
        await copyLink()
      } catch {
        toast.error('Could not share. Copy the address from your browser instead.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button variant="secondary" size="sm" loading={busy} onClick={share}>
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          share
        </span>
        Share this item
      </Button>
      <a
        href={cardUrl}
        download={`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'merch'}.png`}
        className="inline-flex min-h-10 items-center gap-2 rounded-md px-4 py-2 text-sm font-bold text-brand hover:bg-surface-low"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          download
        </span>
        Download card
      </a>
    </div>
  )
}
