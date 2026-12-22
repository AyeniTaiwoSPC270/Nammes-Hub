import { useState } from 'react'
import Button from '../../../components/ui/Button'
import FormField from '../../../components/ui/FormField'
import RichTextField from '../../admin/components/RichTextField'
import { uploadStoryImage } from '../../../data/storyImages'
import { useAuth } from '../../../lib/AuthContext'
import { LIMITS, postProblem, sanitizePost } from '../../../../api/_lib/storyRules.js'

/**
 * The one post form, used by admins and by invited writers. `actions` differ (publish against send for
 * approval), so the caller passes them; each gets the cleaned row once it has passed the checks.
 */
export default function PostEditor({ post, actions, onCancel }) {
  const { user } = useAuth()
  const [form, setForm] = useState({
    title: post?.title ?? '',
    summary: post?.summary ?? '',
    cover_url: post?.cover_url ?? '',
    body: post?.body ?? '',
    tags: (post?.tags ?? []).join(', '),
    author_name: post?.author_name ?? '',
    email_followers: post?.email_followers ?? true,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const upload = (file) => uploadStoryImage(file, user.id)

  async function uploadCover(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const url = await upload(file)
      setForm((current) => ({ ...current, cover_url: url }))
    } catch (problem) {
      setError(problem.message)
    }
  }

  async function run(action) {
    const row = {
      ...sanitizePost(form),
      author_name: form.author_name.trim().slice(0, LIMITS.name),
      email_followers: form.email_followers,
    }
    const problem = postProblem(row)
    if (problem) return setError(problem)
    setError('')
    setBusy(action.label)
    try {
      await action.run(row)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <FormField label="Title" value={form.title} onChange={set('title')} maxLength={LIMITS.title} required />
      <FormField label="Summary" type="textarea" rows={2} value={form.summary} onChange={set('summary')} maxLength={LIMITS.summary} />
      <FormField label="Writer's name" value={form.author_name} onChange={set('author_name')} maxLength={LIMITS.name} />
      <FormField label="Tags" value={form.tags} onChange={set('tags')} helper="Up to five, separated by commas." />
      <label className="flex flex-col gap-1.5 text-sm text-ink">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Cover picture</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadCover} />
        {form.cover_url && (
          <span className="flex items-start gap-3">
            <img src={form.cover_url} alt="" className="h-32 rounded-md object-cover" />
            <Button variant="ghost" size="sm" onClick={() => setForm((current) => ({ ...current, cover_url: '' }))}>Remove</Button>
          </span>
        )}
      </label>
      <RichTextField
        label="Body"
        value={form.body}
        onChange={(body) => setForm((current) => ({ ...current, body }))}
        coverUrl={form.cover_url}
        onUploadPhoto={upload}
      />
      <p className="-mt-2 text-xs text-ink-muted">Quotes (lines starting with &gt;) show as colour boxes on the post.</p>
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={form.email_followers}
          onChange={(event) => setForm((current) => ({ ...current, email_followers: event.target.checked }))}
        />
        Email followers when this is published
      </label>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button key={action.label} variant={action.variant} loading={busy === action.label} disabled={Boolean(busy)} onClick={() => run(action)}>
            {action.label}
          </Button>
        ))}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
