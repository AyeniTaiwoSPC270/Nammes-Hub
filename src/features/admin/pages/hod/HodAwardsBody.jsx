import { useEffect, useMemo, useState } from 'react'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import { deleteAward, saveAward, useHodAwardMutation, useHodAwardsQuery } from '../../../../data/hodStats'
import { Notice, Panel, SaveState } from './HodAdminPanels'

const BLANK = { title: '', awardee: '', player_id: '', team_id: '', sport_id: '', citation: '', photo_url: '', sort: 0 }

/**
 * Only the curated awards live here. The champion, golden boot and fan favourite are computed on the
 * public page from results and votes, so an admin who edits a result does not have to remember to change
 * an award as well.
 */
export default function HodAwardsBody({ bundle }) {
  const edition = bundle?.edition ?? null
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const teams = useMemo(() => bundle?.teams ?? [], [bundle])
  const players = useMemo(
    () => teams.flatMap((team) => (team.players ?? []).map((player) => ({ ...player, team }))),
    [teams],
  )
  const awardsQuery = useHodAwardsQuery(edition?.id)
  const awards = useMemo(() => awardsQuery.data ?? [], [awardsQuery.data])
  const saveMutation = useHodAwardMutation(saveAward)
  const deleteMutation = useHodAwardMutation(deleteAward)

  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(BLANK)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const editing = awards.find((award) => award.id === editingId) ?? null
  const isEditing = editingId !== null

  useEffect(() => {
    setForm(
      editing
        ? {
            title: editing.title ?? '',
            awardee: editing.awardee ?? '',
            player_id: editing.player_id ?? '',
            team_id: editing.team_id ?? '',
            sport_id: editing.sport_id ?? '',
            citation: editing.citation ?? '',
            photo_url: editing.photo_url ?? '',
            sort: editing.sort ?? 0,
          }
        : BLANK,
    )
    setError('')
    setMessage('')
  }, [editingId, edition, awards, editing])

  if (!edition) return <Notice>Create the edition on the Edition tab first.</Notice>

  function setField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }))
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!form.title.trim()) {
      setError('Give the award a title.')
      return
    }
    if (!form.awardee.trim() && !form.player_id && !form.team_id) {
      setError('Name who the award is for — a player, a level, or a typed name.')
      return
    }
    try {
      await saveMutation.mutateAsync({
        id: editing?.id ?? crypto.randomUUID(),
        edition_id: edition.id,
        sport_id: form.sport_id || null,
        player_id: form.player_id || null,
        team_id: form.team_id || null,
        title: form.title,
        awardee: form.awardee,
        citation: form.citation,
        photo_url: form.photo_url,
        sort: form.sort,
      })
      setMessage(editing ? 'Award saved.' : 'Award added.')
      setEditingId(null)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function handleDelete(award) {
    if (!window.confirm(`Remove the ${award.title} award?`)) return
    setError('')
    try {
      await deleteMutation.mutateAsync(award.id)
      if (editingId === award.id) setEditingId(null)
      setMessage('Award removed.')
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  function nameOf(award) {
    const player = players.find((row) => row.id === award.player_id)
    if (player) return `${player.full_name} · ${player.team.level}L`
    const team = teams.find((row) => row.id === award.team_id)
    if (team) return team.name || `${team.level} Level`
    return award.awardee || 'TBA'
  }

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={isEditing ? (editing ? `Edit ${editing.title}` : 'Add an award') : "Organisers' awards"}
        description="For awards the results cannot produce: MVP, best dressed, sportsmanship. The champion, golden boot and fan favourite are computed automatically and are not listed here."
        actions={
          isEditing ? null : (
            <Button size="sm" onClick={() => setEditingId('new')}>
              Add award
            </Button>
          )
        }
      >
        {awardsQuery.isLoading ? (
          <p className="text-sm text-ink-muted">Loading awards…</p>
        ) : awardsQuery.isError ? (
          <p className="text-sm text-danger">Awards could not be loaded. They may not exist yet — apply the 20261129170000 migration.</p>
        ) : !isEditing ? (
          awards.length === 0 ? (
            <p className="text-sm text-ink-muted">No organiser awards yet. The public page simply omits the section.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {awards.map((award) => (
                <li key={award.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink-900">{award.title}</div>
                    <div className="truncate text-sm text-ink-muted">
                      {nameOf(award)}
                      {award.sport_id ? ` · ${sports.find((sport) => sport.id === award.sport_id)?.name ?? ''}` : ' · Edition-wide'}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditingId(award.id)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(award)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <form onSubmit={handleSave} className="flex max-w-2xl flex-col gap-4">
            <FormField
              label="Award title"
              value={form.title}
              onChange={(event) => setField('title', event.target.value)}
              placeholder="Most Valuable Player"
              required
            />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-ink-900">Player (optional)</span>
              <select
                value={form.player_id}
                onChange={(event) => setField('player_id', event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
              >
                <option value="">No player</option>
                {players.map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.full_name} — {player.team.level}L
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-ink-900">Level (optional)</span>
              <select
                value={form.team_id}
                onChange={(event) => setField('team_id', event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
              >
                <option value="">No level</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name || `${team.level} Level`} — {sports.find((sport) => sport.id === team.sport_id)?.name ?? ''}
                  </option>
                ))}
              </select>
            </label>
            <FormField
              label="Name (if no player or level)"
              value={form.awardee}
              onChange={(event) => setField('awardee', event.target.value)}
              placeholder="The 300L supporters"
              helper="A typed name is used when the award belongs to nobody on a roster."
            />
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-ink-900">Sport (optional)</span>
              <select
                value={form.sport_id}
                onChange={(event) => setField('sport_id', event.target.value)}
                className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
              >
                <option value="">Edition-wide</option>
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-ink-900">Citation</span>
              <textarea
                value={form.citation}
                onChange={(event) => setField('citation', event.target.value)}
                rows={3}
                maxLength={300}
                className="rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                placeholder="Why this award was given."
              />
            </label>
            <FormField
              label="Photo URL"
              type="url"
              value={form.photo_url}
              onChange={(event) => setField('photo_url', event.target.value)}
              placeholder="https://example.com/photo.jpg"
              helper="Must start with https://."
            />
            <FormField
              label="Order"
              type="number"
              value={form.sort}
              onChange={(event) => setField('sort', event.target.value)}
            />
            <SaveState error={error} message={message} />
            <div className="flex gap-2">
              <Button type="submit" loading={saveMutation.isPending}>
                {editing ? 'Save award' : 'Create award'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Panel>

      {!isEditing && <SaveState error={error} message={message} />}
    </div>
  )
}
