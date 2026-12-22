import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/ui/Button'
import ErrorState from '../../../components/ui/ErrorState'
import FormField from '../../../components/ui/FormField'
import { inviteBlogWriter, removeBlogWriter, useBlogWritersQuery } from '../../../data/blog'
import { useToast } from '../../../lib/ToastContext'

export default function AdminBlogWriters() {
  const query = useBlogWritersQuery()
  const client = useQueryClient()
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = () => client.invalidateQueries({ queryKey: ['blog_writers'] })

  async function invite(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await inviteBlogWriter(email)
      setEmail('')
      refresh()
      toast.success('Writer added. Send them to /blog/write.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-[640px]">
      <form onSubmit={invite} className="flex flex-col gap-3">
        <FormField label="Account email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <Button type="submit" className="self-start" loading={busy}>Invite writer</Button>
      </form>
      {query.isError && <ErrorState message="Couldn't load writers." onRetry={query.refetch} />}
      <ul className="mt-6 flex flex-col gap-2">
        {(query.data ?? []).map((writer) => (
          <li key={writer.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-hairline bg-surface p-3">
            <span className="text-sm text-ink">{writer.full_name || writer.email} <span className="text-ink-muted">{writer.full_name ? writer.email : ''}</span></span>
            <button
              type="button"
              className="text-sm font-semibold text-danger"
              onClick={async () => {
                if (!window.confirm(`Stop ${writer.email} writing for the blog?`)) return
                try {
                  await removeBlogWriter(writer.user_id)
                  refresh()
                } catch (error) {
                  toast.error(error.message)
                }
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
