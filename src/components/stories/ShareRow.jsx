import Button from '../ui/Button'
import { copyLink, shareArticle, whatsappUrl } from '../../lib/share'
import { useToast } from '../../lib/ToastContext'
import { WhatsAppIcon } from '../SocialIcons'

export default function ShareRow({ title, path }) {
  const toast = useToast()
  async function copy() {
    if (await copyLink(path)) toast.success('Link copied to clipboard.')
    else toast.error('Could not copy the link. Copy it from the address bar.')
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => window.open(whatsappUrl(title, path), '_blank', 'noopener,noreferrer')}>
        <WhatsAppIcon className="h-4 w-4" />
        WhatsApp
      </Button>
      <Button variant="ghost" size="sm" onClick={copy}>
        <span className="material-symbols-outlined text-base" aria-hidden="true">link</span>
        Copy link
      </Button>
      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
        <Button variant="ghost" size="sm" onClick={() => shareArticle({ title, path })}>
          <span className="material-symbols-outlined text-base" aria-hidden="true">share</span>
          Share
        </Button>
      )}
    </div>
  )
}
