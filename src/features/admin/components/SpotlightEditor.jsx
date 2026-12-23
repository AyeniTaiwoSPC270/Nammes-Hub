import { useState } from 'react'
import Button from '../../../components/ui/Button'
import FormField from '../../../components/ui/FormField'
import RichTextField from './RichTextField'
import { spotlightHeadline } from '../../../components/stories/storyFormat'
import { uploadStoryImage } from '../../../data/storyImages'
import { useManagedPostsQuery } from '../../../data/blog'
import { useAuth } from '../../../lib/AuthContext'
import { LIMITS, LINK_TYPES, SPOTLIGHT_KINDS, sanitizeSpotlight, spotlightProblem } from '../../../../api/_lib/storyRules.js'

const SELECT = 'min-h-11 rounded-md border border-hairline bg-surface px-3 text-ink'
const LABEL = 'text-xs font-semibold uppercase tracking-[.05em] text-brand-orange'

export default function SpotlightEditor({ row, onSave, onCancel }) {
  const { user } = useAuth()
  // Missing only until the blog migration runs; the picker then has nothing to offer.
  const posts = (useManagedPostsQuery().data ?? []).filter((post) => post.status === 'published')
  const [form, setForm] = useState(() => ({
    kind: row?.kind ?? 'student',
    name: row?.name ?? '',
    headline: row?.headline ?? '',
    page_title: row?.page_title ?? '',
    level_or_year: row?.level_or_year ?? '',
    photo_url: row?.photo_url ?? '',
    bio: row?.bio ?? '',
    story: row?.story ?? '',
    qa: row?.qa ?? [],
    achievements: (row?.achievements ?? []).join('\n'),
    links: row?.links ?? {},
    related_post_id: row?.related_post_id ?? '',
    email_followers: row?.email_followers ?? true,
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))
  const upload = (file) => uploadStoryImage(file, user.id)
  const setQa = (index, key, value) =>
    setForm((current) => ({ ...current, qa: current.qa.map((item, i) => (i === index ? { ...item, [key]: value } : item)) }))

  async function uploadPhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const url = await upload(file)
      setForm((current) => ({ ...current, photo_url: url }))
    } catch (problem) {
      setError(problem.message)
    }
  }

  async function save(status) {
    const clean = sanitizeSpotlight(form)
    const problem = status === 'published' ? spotlightProblem(clean) : clean.name ? '' : 'Add a name.'
    if (problem) return setError(problem)
    setError('')
    setBusy(status)
    const next = { ...clean, status, email_followers: form.email_followers }
    if (posts.length || row?.related_post_id) next.related_post_id = form.related_post_id || null
    try {
      await onSave(next)
    } catch (failure) {
      setError(failure.message)
      setBusy('')
    }
  }

  return (
    <div className="flex max-w-[800px] flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>Category</span>
        <select value={form.kind} onChange={set('kind')} className={SELECT}>
          {SPOTLIGHT_KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
        </select>
      </label>
      <FormField label="Name" value={form.name} onChange={set('name')} maxLength={LIMITS.name} required />
      <FormField label="Headline" value={form.headline} onChange={set('headline')} maxLength={LIMITS.headline} />
      <FormField
        label="Page title"
        value={form.page_title}
        onChange={set('page_title')}
        maxLength={LIMITS.pageTitle}
        placeholder={spotlightHeadline({ kind: form.kind, name: form.name })}
        helper="The big title on their page and share card. Leave blank to use the one shown in grey."
      />
      <FormField label="Level or graduation year" value={form.level_or_year} onChange={set('level_or_year')} maxLength={LIMITS.level} />
      <label className="flex flex-col gap-1.5 text-sm text-ink">
        <span className={LABEL}>Photo</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} />
        {form.photo_url && (
          <span className="flex items-start gap-3">
            <img src={form.photo_url} alt="" className="h-40 rounded-md object-cover" />
            <Button variant="ghost" size="sm" onClick={() => setForm((current) => ({ ...current, photo_url: '' }))}>Remove</Button>
          </span>
        )}
      </label>
      <FormField label="Short bio" type="textarea" rows={3} value={form.bio} onChange={set('bio')} maxLength={LIMITS.bio} />
      <RichTextField label="Story" value={form.story} onChange={(story) => setForm((current) => ({ ...current, story }))} onUploadPhoto={upload} />
      <p className="-mt-2 text-xs text-ink-muted">The first quote (a line starting with &gt;) goes in the orange box beside the story.</p>

      <fieldset className="flex flex-col gap-3">
        <legend className={LABEL}>Questions and answers</legend>
        {form.qa.map((item, index) => (
          <div key={index} className="flex flex-col gap-2 rounded-md border border-hairline p-3">
            <FormField label="Question" value={item.q} onChange={(event) => setQa(index, 'q', event.target.value)} maxLength={LIMITS.question} />
            <FormField label="Answer" type="textarea" rows={3} value={item.a} onChange={(event) => setQa(index, 'a', event.target.value)} maxLength={LIMITS.answer} />
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setForm((current) => ({ ...current, qa: current.qa.filter((_, i) => i !== index) }))}>
              Remove question
            </Button>
          </div>
        ))}
        {form.qa.length < LIMITS.qa && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setForm((current) => ({ ...current, qa: [...current.qa, { q: '', a: '' }] }))}>
            Add a question
          </Button>
        )}
      </fieldset>

      <FormField label="Achievements" type="textarea" rows={4} value={form.achievements} onChange={set('achievements')} helper="One per line." />
      {LINK_TYPES.map((type) => (
        <FormField
          key={type.key}
          label={`${type.label} link`}
          type="url"
          placeholder="https://"
          value={form.links[type.key] ?? ''}
          onChange={(event) => setForm((current) => ({ ...current, links: { ...current.links, [type.key]: event.target.value } }))}
        />
      ))}
      {posts.length > 0 && (
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Related blog post</span>
          <select value={form.related_post_id} onChange={set('related_post_id')} className={SELECT}>
            <option value="">None</option>
            {posts.map((post) => <option key={post.id} value={post.id}>{post.title}</option>)}
          </select>
        </label>
      )}
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={form.email_followers} onChange={(event) => setForm((current) => ({ ...current, email_followers: event.target.checked }))} />
        Email followers when this is published
      </label>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button loading={busy === 'published'} disabled={Boolean(busy)} onClick={() => save('published')}>
          {row?.status === 'published' ? 'Save changes' : 'Publish'}
        </Button>
        <Button variant="secondary" loading={busy === 'draft'} disabled={Boolean(busy)} onClick={() => save('draft')}>
          {row?.status === 'published' ? 'Unpublish to draft' : 'Save draft'}
        </Button>
        {row?.status === 'published' && (
          <Button variant="ghost" loading={busy === 'archived'} disabled={Boolean(busy)} onClick={() => save('archived')}>Archive</Button>
        )}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
