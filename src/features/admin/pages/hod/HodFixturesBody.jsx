import { Fragment, useEffect, useMemo, useState } from 'react'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import {
  useDeleteMatchMutation,
  useFillBracketMutation,
  useGenerateFixturesMutation,
  useSaveMatchMutation,
} from '../../../../data/hod'
import {
  compareMatches,
  describeFormat,
  generateFixtures,
  knockoutSize,
} from '../../../../../api/_lib/hodFormat.js'
import { formatScore, scoreLabel, startLabel, venuePlaceholder } from '../../../../../api/_lib/hodPresets.js'
import { teamLabel } from '../../../../../api/_lib/hodStandings.js'
import { formatDateTimeLocal, formatKickoff, lagosInputToIso } from '../../../../lib/hodTime'
import { Notice, Panel, SaveState, SportPicker } from './HodAdminPanels'

const STAGE_HEADINGS = {
  group: 'Group matches',
  quarter: 'Quarter-finals',
  semi: 'Semi-finals',
  third: 'Third place',
  final: 'Final',
}

/** A league stores its only stage as `group`; naming it "Group matches" invents a knockout it does not have. */
function stageName(match, sport) {
  if (match.stage === 'group' && sport?.format?.kind === 'league') return 'League matches'
  return STAGE_HEADINGS[match.stage] ?? match.stage
}

function FixtureRow({ match, teams, stageCount, sport }) {
  const saveMutation = useSaveMatchMutation()
  const deleteMutation = useDeleteMatchMutation()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    home_team_id: match.home_team_id ?? '',
    away_team_id: match.away_team_id ?? '',
    starts_at: formatDateTimeLocal(match.starts_at),
    venue: match.venue ?? '',
  })
  const [error, setError] = useState('')
  const preset = sport?.preset

  useEffect(() => {
    setForm({
      home_team_id: match.home_team_id ?? '',
      away_team_id: match.away_team_id ?? '',
      starts_at: formatDateTimeLocal(match.starts_at),
      venue: match.venue ?? '',
    })
  }, [match.id, match.home_team_id, match.away_team_id, match.starts_at, match.venue])

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    if (form.home_team_id && form.home_team_id === form.away_team_id) {
      setError('A match needs two different levels.')
      return
    }
    try {
      await saveMutation.mutateAsync({
        ...match,
        home_team_id: form.home_team_id || null,
        away_team_id: form.away_team_id || null,
        starts_at: lagosInputToIso(form.starts_at),
        venue: form.venue,
      })
      setEditing(false)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this fixture? A result entered for it is lost.')) return
    setError('')
    try {
      await deleteMutation.mutateAsync(match.id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const home = teams.find((team) => team.id === match.home_team_id)
  const away = teams.find((team) => team.id === match.away_team_id)

  if (editing) {
    return (
      <tr className="border-b border-hairline bg-surface-low">
        <td colSpan={7} className="px-3 py-4">
          <form onSubmit={handleSave} className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto]">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Home</span>
              <select
                value={form.home_team_id}
                onChange={(event) => setForm((previous) => ({ ...previous, home_team_id: event.target.value }))}
                className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">TBD</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {teamLabel(team)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Away</span>
              <select
                value={form.away_team_id}
                onChange={(event) => setForm((previous) => ({ ...previous, away_team_id: event.target.value }))}
                className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">TBD</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {teamLabel(team)}
                  </option>
                ))}
              </select>
            </label>
            <FormField
              label={`${startLabel(preset)} (Lagos)`}
              type="datetime-local"
              value={form.starts_at}
              onChange={(event) => setForm((previous) => ({ ...previous, starts_at: event.target.value }))}
            />
            <FormField
              label="Venue"
              value={form.venue}
              onChange={(event) => setForm((previous) => ({ ...previous, venue: event.target.value }))}
              placeholder={venuePlaceholder(preset)}
            />
            <div className="flex items-end gap-2">
              <Button type="submit" size="sm" loading={saveMutation.isPending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
            {error && <p className="text-sm text-danger md:col-span-5">{error}</p>}
          </form>
        </td>
      </tr>
    )
  }

  return (
    <tr className="border-b border-hairline hover:bg-surface-low">
      <td className="px-3 py-3 text-sm text-ink-muted">
        {stageName(match, sport)}
        {stageCount > 1 && match.stage !== 'final' ? ` ${match.slot}` : ''}
      </td>
      <td className="px-3 py-3 text-sm font-semibold text-ink-900">{home ? teamLabel(home) : 'TBD'}</td>
      <td className="px-3 py-3 text-sm tabular-nums text-ink">
        {match.home_score != null
          ? `${formatScore(match.home_score)} – ${formatScore(match.away_score)}`
          : '—'}
      </td>
      <td className="px-3 py-3 text-sm font-semibold text-ink-900">{away ? teamLabel(away) : 'TBD'}</td>
      <td className="px-3 py-3 text-sm text-ink">{formatKickoff(match.starts_at)}</td>
      <td className="px-3 py-3 text-sm text-ink-muted">{match.venue || '—'}</td>
      <td className="px-3 py-3 text-right">
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={handleDelete} loading={deleteMutation.isPending}>
            Delete
          </Button>
        </div>
      </td>
    </tr>
  )
}

export default function HodFixturesBody({ bundle }) {
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const [sportId, setSportId] = useState(sports[0]?.id ?? null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const generateMutation = useGenerateFixturesMutation()
  const fillMutation = useFillBracketMutation()

  useEffect(() => {
    if (sportId && sports.some((sport) => sport.id === sportId)) return
    setSportId(sports[0]?.id ?? null)
  }, [sports, sportId])

  if (!bundle?.edition) return <Notice>Create the edition on the Edition tab first.</Notice>

  const sport = sports.find((row) => row.id === sportId) ?? null
  const teams = (bundle.teams ?? []).filter((team) => team.sport_id === sportId)
  const matches = (bundle.matches ?? []).filter((match) => match.sport_id === sportId)

  if (!sport) return <Notice>Add a sport on the Sports tab first.</Notice>

  const size = knockoutSize(teams, sport.format)
  const preview = generateFixtures({ sportId: sport.id, teams, format: sport.format })
  const groups = []
  for (const match of [...matches].sort(compareMatches)) {
    let group = groups.find((entry) => entry.stage === match.stage)
    if (!group) {
      group = { stage: match.stage, matches: [] }
      groups.push(group)
    }
    group.matches.push(match)
  }

  async function handleGenerate() {
    setError('')
    setMessage('')
    if (sport.format?.kind === 'group_knockout' && !size) {
      setError('This format does not add up to a bracket of 2, 4 or 8. Fix the qualifiers or the seeded levels.')
      return
    }
    if (
      !window.confirm(
        `Create ${preview.length} fixtures for ${sport.name}? Rows that already exist are left alone.`,
      )
    ) {
      return
    }
    try {
      const result = await generateMutation.mutateAsync({
        sportId: sport.id,
        teams,
        format: sport.format,
        existingMatches: matches,
      })
      setMessage(
        result.inserted === 0 && result.removed === 0
          ? 'Every fixture in this format already exists.'
          : `${result.inserted} fixtures added${result.skipped ? `, ${result.skipped} left alone` : ''}${
              result.removed ? `, ${result.removed} stale rows removed` : ''
            }.`,
      )
    } catch (generateError) {
      setError(generateError.message)
    }
  }

  async function handleFill() {
    setError('')
    setMessage('')
    try {
      const updated = await fillMutation.mutateAsync({
        teams,
        format: sport.format,
        preset: sport.preset,
        matches,
      })
      setMessage(updated === 0 ? 'The bracket is already up to date.' : `${updated} knockout slots filled.`)
    } catch (fillError) {
      setError(fillError.message)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SportPicker sports={sports} value={sportId} onChange={setSportId} />

      <Panel
        title={sport.name}
        description={describeFormat(sport.format, teams)}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={handleFill} loading={fillMutation.isPending} disabled={teams.length === 0}>
              Fill bracket
            </Button>
            <Button size="sm" onClick={handleGenerate} loading={generateMutation.isPending} disabled={teams.length === 0}>
              Generate from format
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          {teams.length === 0 && (
            <Notice tone="warning">Add this sport&rsquo;s level teams on the Squads tab first.</Notice>
          )}
          {sport.format?.kind === 'group_knockout' && !size && teams.length > 0 && (
            <Notice tone="warning">
              This bracket does not add up: seeded levels plus qualifiers must be 2, 4 or 8.
            </Notice>
          )}
          {sport.format?.kind === 'placing' ? (
            <Notice>
              A placing sport has no fixtures. Record its finishing order on the Squads tab.
            </Notice>
          ) : matches.length === 0 ? (
            <p className="text-sm text-ink-muted">
              No fixtures yet. Generating will create {preview.length} rows for this format.
            </p>
          ) : (
            <div className="nm-table-wrap overflow-x-auto">
              <table className="w-full border-collapse overflow-hidden rounded-sm border border-hairline font-body">
                <thead>
                  <tr>
                    {['Stage', 'Home', scoreLabel(sport.preset), 'Away', startLabel(sport.preset), 'Venue', ''].map((heading, index) => (
                      <th
                        key={index}
                        className="border-b border-hairline bg-surface-low px-3 py-2.5 text-left font-body text-xs font-semibold uppercase tracking-[.05em] text-ink"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <Fragment key={group.stage}>
                      <tr className="bg-surface-low">
                        <td colSpan={7} className="border-b border-hairline px-3 py-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600">
                          {stageName({ stage: group.stage }, sport)}
                        </td>
                      </tr>
                      {group.matches.map((match) => (
                        <FixtureRow
                          key={match.id}
                          match={match}
                          teams={teams}
                          stageCount={group.matches.length}
                          sport={sport}
                        />
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <SaveState error={error} message={message} />
          <p className="text-xs text-ink-muted">
            Regenerating never deletes a row that already has a result. {startLabel(sport.preset)} times are
            entered and shown in Africa/Lagos.
          </p>
        </div>
      </Panel>
    </div>
  )
}
