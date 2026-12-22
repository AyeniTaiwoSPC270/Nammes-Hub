import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import FormField from '../../../components/ui/FormField'
import Reveal from '../../../components/ui/Reveal'
import StoryGate from '../../../components/stories/StoryGate'
import { sendSubmission } from '../../../data/storyCommunity'
import { uploadStoryImage } from '../../../data/storyImages'
import { useAuth } from '../../../lib/AuthContext'
import { LIMITS, LINK_TYPES, SPOTLIGHT_KINDS, sanitizeSubmission, submissionProblem } from '../../../../api/_lib/storyRules.js'

const EMPTY = { type: 'nomination', kind: 'student', name: '', headline: '', level_or_year: '', message: '', photo_url: '', links: {} }

function Form() {
  const { user, loading } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const url = await uploadStoryImage(file, user.id)
      setForm((current) => ({ ...current, photo_url: url }))
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    const row = sanitizeSubmission(form)
    const problem = submissionProblem(row)
    if (problem) return setError(problem)
    setBusy(true)
    setError('')
    try {
      await sendSubmission(row)
      setSent(true)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return null
  if (!user) return <EmptyState icon="lock" title="Sign in to suggest someone" action={{ label: 'Sign in', to: '/login' }} />
  if (sent) {
    return <EmptyState icon="check_circle" title="Thank you. The admins will take a look." action={{ label: 'Back to Spotlight', to: '/spotlight' }} />
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset className="flex flex-wrap gap-4 text-sm text-ink">
        <legend className="mb-1 text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Who is this about?</legend>
        {[['nomination', 'Someone else'], ['self', 'Me or my team']].map(([value, label]) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" name="type" value={value} checked={form.type === value} onChange={set('type')} />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Category</span>
        <select value={form.kind} onChange={set('kind')} className="min-h-11 rounded-md border border-hairline bg-surface px-3 text-ink">
          {SPOTLIGHT_KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
        </select>
      </label>
      <FormField label="Name" value={form.name} onChange={set('name')} required maxLength={LIMITS.name} />
      <FormField label="One-line headline" value={form.headline} onChange={set('headline')} maxLength={LIMITS.headline} />
      <FormField label="Level or graduation year" value={form.level_or_year} onChange={set('level_or_year')} maxLength={LIMITS.level} />
      <FormField label="What have they done?" type="textarea" rows={8} value={form.message} onChange={set('message')} required maxLength={LIMITS.message} />
      {LINK_TYPES.map((type) => (
        <FormField
          key={type.key}
          label={`${type.label} link (optional)`}
          type="url"
          placeholder="https://"
          value={form.links[type.key] ?? ''}
          onChange={(event) => setForm((current) => ({ ...current, links: { ...current.links, [type.key]: event.target.value } }))}
        />
      ))}
      <label className="flex flex-col gap-1.5 text-sm text-ink">
        <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Photo (optional)</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
        {form.photo_url && <img src={form.photo_url} alt="" className="h-32 w-32 rounded-md object-cover" />}
      </label>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <Button type="submit" loading={busy}>Send suggestion</Button>
    </form>
  )
}

export default function SpotlightNominate() {
  return (
    <StoryGate flag="spotlight" title="Spotlight">
      <Reveal>
        <div className="mx-auto max-w-[640px] px-5 py-10 sm:px-6">
          <Link to="/spotlight" className="text-sm font-semibold text-brand-orange hover:underline">Back to Spotlight</Link>
          <h1 className="mt-3 text-3xl font-bold text-ink-900">Suggest a spotlight</h1>
          <p className="mb-6 mt-2 text-ink-muted">
            Know someone doing something worth celebrating? Tell us. If an admin picks it up, it may be published with the name,
            photo and links you give here.
          </p>
          <Form />
        </div>
      </Reveal>
    </StoryGate>
  )
}
