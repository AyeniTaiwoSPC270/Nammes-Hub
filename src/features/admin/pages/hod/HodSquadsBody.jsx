import { useEffect, useMemo, useState } from 'react'
import Button from '../../../../components/ui/Button'
import FormField from '../../../../components/ui/FormField'
import { useAllFormsQuery, useFormQuery } from '../../../../data/forms'
import { useOwnAdminRowQuery } from '../../../../data/admins'
import { useAuth } from '../../../../lib/AuthContext'
import {
  useDeletePlayerMutation,
  useDeletePlacementMutation,
  useSavePlacementMutation,
  useSavePlayerMutation,
  useSaveTeamMutation,
  useSaveBoardGameMutation,
  useDeleteBoardGameMutation,
} from '../../../../data/hod'
import {
  representativeLabel,
  representativeNoun,
  squadFields,
  squadNumber,
} from '../../../../../api/_lib/hodPresets.js'
import { LEVELS, teamLabel } from '../../../../../api/_lib/hodStandings.js'
import { Notice, Panel, SaveState, Segmented, SportPicker } from './HodAdminPanels'

/**
 * One four-level table. Ludo is entered as a finishing order, scrabble as a score per level; which one is the
 * sport's preset, exactly as the desk decides it for a two-sided board.
 *
 * Nothing is submitted half-filled: `boardSeason` refuses a game with fewer than four seats, so a partial entry
 * saved here would show as no result at all. The form says so instead of writing a row the table ignores.
 */
function BoardGamesPanel({ sport, teams, games }) {
  const saveMutation = useSaveBoardGameMutation()
  const deleteMutation = useDeleteBoardGameMutation()
  const isScore = sport.preset === 'scrabble'
  const [order, setOrder] = useState(['', '', '', ''])
  const [scores, setScores] = useState({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function record(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    const picked = isScore
      ? teams
          .map((team) => ({ team_id: team.id, score: scores[team.id] }))
          .filter((seat) => seat.score !== '' && seat.score != null)
      : order
          .map((teamId, index) => ({ team_id: teamId, place: index + 1 }))
          .filter((seat) => seat.team_id)

    if (picked.length !== 4) {
      setError(isScore ? 'Enter a score for all four levels.' : 'Pick a level for every place, 1st to 4th.')
      return
    }
    if (!isScore && new Set(order).size !== 4) {
      setError('A level cannot finish in two places.')
      return
    }
    try {
      await saveMutation.mutateAsync({ sport_id: sport.id, seats: picked })
      setOrder(['', '', '', ''])
      setScores({})
      setMessage('Game recorded.')
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return (
    <Panel
      title="Board games"
      description="Each table seats all four levels. The season table ranks levels by what they have scored across these games."
    >
      <form onSubmit={record} className="flex flex-col gap-3">
        {isScore
          ? teams.map((team) => (
              <label key={team.id} className="flex items-center gap-3">
                <span className="w-24 text-sm font-semibold text-ink-muted">{teamLabel(team)}</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={scores[team.id] ?? ''}
                  onChange={(event) => setScores((previous) => ({ ...previous, [team.id]: event.target.value }))}
                  className="min-h-11 w-32 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                />
              </label>
            ))
          : order.map((value, index) => (
              <label key={index} className="flex items-center gap-3">
                <span className="w-24 text-sm font-semibold text-ink-muted">{index + 1}.</span>
                <select
                  value={value}
                  onChange={(event) =>
                    setOrder((previous) => previous.map((row, rowIndex) => (rowIndex === index ? event.target.value : row)))
                  }
                  className="min-h-11 flex-1 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="">—</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {teamLabel(team)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
        <div>
          <Button type="submit" loading={saveMutation.isPending}>
            Record game
          </Button>
        </div>
        <SaveState error={error} message={message} />
      </form>

      {games.length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-hairline border-t border-hairline">
          {games.map((game) => (
            <li key={game.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="text-ink-muted">
                {game.played_at ? new Date(game.played_at).toLocaleDateString() : 'Undated'} —{' '}
                {(game.seats ?? [])
                  .map((seat) => {
                    const team = teams.find((row) => row.id === seat.team_id)
                    return `${team ? teamLabel(team) : '—'} ${seat.place ? `(${seat.place})` : `(${seat.score ?? '—'})`}`
                  })
                  .join(' · ')}
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={() => deleteMutation.mutate(game.id)}
                loading={deleteMutation.isPending}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function PlayerForm({ teamId, sport, isOwner }) {
  const saveMutation = useSavePlayerMutation()
  // A chess level's "number" is its board, scrabble has reps and no position, and asking an athletics
  // squad for a jersey number is the football form printed on nine other sports.
  const fields = squadFields(sport?.preset)
  const noun = representativeLabel(sport?.preset)
  const [form, setForm] = useState({ full_name: '', jersey_no: '', role: '', is_captain: false })
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!form.full_name.trim()) {
      setError('A name is required.')
      return
    }
    try {
      await saveMutation.mutateAsync({
        id: crypto.randomUUID(),
        team_id: teamId,
        ...form,
        // A non-owner admin's squad edit queues like any other content change; the owner's writes directly.
        review: isOwner ? null : 'insert',
      })
      setForm({ full_name: '', jersey_no: '', role: '', is_captain: false })
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2 lg:grid-cols-4">
      <FormField
        label={noun}
        value={form.full_name}
        onChange={(event) => setForm((previous) => ({ ...previous, full_name: event.target.value }))}
        placeholder="Full name"
      />
      {fields.number && (
        <FormField
          label={fields.number}
          type="number"
          value={form.jersey_no}
          onChange={(event) => setForm((previous) => ({ ...previous, jersey_no: event.target.value }))}
        />
      )}
      {fields.role && (
        <FormField
          label={fields.role}
          value={form.role}
          onChange={(event) => setForm((previous) => ({ ...previous, role: event.target.value }))}
          placeholder={fields.rolePlaceholder}
        />
      )}
      <div className="flex items-end gap-2">
        {fields.captain && (
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={form.is_captain}
              onChange={(event) => setForm((previous) => ({ ...previous, is_captain: event.target.checked }))}
              className="h-5 w-5 rounded-sm border-hairline text-brand"
            />
            Captain
          </label>
        )}
        <Button type="submit" size="sm" loading={saveMutation.isPending}>
          Add
        </Button>
      </div>
      {error && <p className="text-sm text-danger sm:col-span-2 lg:col-span-4">{error}</p>}
    </form>
  )
}

function LevelTeam({ sportId, level, team, sport, isOwner }) {
  const saveTeam = useSaveTeamMutation()
  const deletePlayer = useDeletePlayerMutation()
  const [name, setName] = useState(team?.name ?? '')
  const [entry, setEntry] = useState(team?.entry ?? 'group')
  const [signupFormId, setSignupFormId] = useState(team?.signup_form_id ?? '')
  const [nameQuestion, setNameQuestion] = useState(team?.signup_name_question ?? '')
  const [roleQuestion, setRoleQuestion] = useState(team?.signup_role_question ?? '')
  const [jerseyQuestion, setJerseyQuestion] = useState(team?.signup_jersey_question ?? '')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const formsQuery = useAllFormsQuery()
  const questionsQuery = useFormQuery(signupFormId || null)
  const questions = questionsQuery.data?.questions ?? []

  useEffect(() => {
    setName(team?.name ?? '')
    setEntry(team?.entry ?? 'group')
    setSignupFormId(team?.signup_form_id ?? '')
    setNameQuestion(team?.signup_name_question ?? '')
    setRoleQuestion(team?.signup_role_question ?? '')
    setJerseyQuestion(team?.signup_jersey_question ?? '')
  }, [team?.id, team?.name, team?.entry, team?.signup_form_id, team?.signup_name_question, team?.signup_role_question, team?.signup_jersey_question])

  async function handleTeam(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    try {
      await saveTeam.mutateAsync({
        id: team?.id ?? crypto.randomUUID(),
        sport_id: sportId,
        level,
        name,
        entry,
        signup_form_id: signupFormId,
        signup_name_question: nameQuestion,
        signup_role_question: roleQuestion,
        signup_jersey_question: jerseyQuestion,
        review: isOwner ? null : team ? 'update' : 'insert',
      })
      setMessage(isOwner ? 'Team saved.' : 'Team change submitted for review.')
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  async function removePlayer(player) {
    if (!window.confirm(`Remove ${player.full_name} from the squad?`)) return
    setError('')
    try {
      await deletePlayer.mutateAsync(player.id)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const preset = sport?.preset
  const fields = squadFields(preset)

  if (!team) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline py-3">
        <span className="text-sm font-semibold text-ink-900">{level} Level</span>
        <Button
          size="sm"
          variant="secondary"
          loading={saveTeam.isPending}
          onClick={() =>
            saveTeam.mutateAsync({
              id: crypto.randomUUID(),
              sport_id: sportId,
              level,
              name: null,
              entry: 'group',
              review: isOwner ? null : 'insert',
            })
          }
        >
          Add team
        </Button>
      </div>
    )
  }

  return (
    <details className="border-b border-hairline py-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold text-ink-900">
          {teamLabel(team)}
          {team.entry === 'knockout' && (
            <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[.03em] text-orange-600">
              Seeded
            </span>
          )}
        </span>
        <span className="text-xs text-ink-muted">
          {(team.players ?? []).length} {representativeNoun(preset, (team.players ?? []).length)}
        </span>
      </summary>

      <form onSubmit={handleTeam} className="mt-2 flex max-w-xl flex-col gap-3">
        <FormField
          label="Team name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          helper={`Leave blank to show “${level} Level”.`}
        />
        <Segmented
          label="Entry"
          value={entry}
          onChange={setEntry}
          options={[
            { value: 'group', label: 'Group stage' },
            { value: 'knockout', label: 'Already qualified' },
          ]}
        />

        <fieldset className="rounded-md border border-hairline p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">
            Squad signup form
          </legend>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">
            Form
            <select
              value={signupFormId}
              onChange={(event) => {
                // A different form has different questions, so the old mapping cannot survive it.
                setSignupFormId(event.target.value)
                setNameQuestion('')
                setRoleQuestion('')
                setJerseyQuestion('')
              }}
              className="min-h-10 rounded-md border border-hairline bg-surface px-2.5 text-sm text-ink"
            >
              <option value="">No form — enter the squad by hand</option>
              {(formsQuery.data ?? []).map((form) => (
                <option key={form.id} value={form.id}>
                  {form.title}
                </option>
              ))}
            </select>
          </label>

          {signupFormId && (
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[
                { label: 'Name question', value: nameQuestion, set: setNameQuestion },
                { label: 'Role question', value: roleQuestion, set: setRoleQuestion },
                { label: 'Jersey question', value: jerseyQuestion, set: setJerseyQuestion },
              ].map((field) => (
                <label key={field.label} className="flex flex-col gap-1 text-xs text-ink-muted">
                  {field.label}
                  <select
                    value={field.value}
                    onChange={(event) => field.set(event.target.value)}
                    className="min-h-10 rounded-md border border-hairline bg-surface px-2.5 text-sm text-ink"
                  >
                    <option value="">Not mapped</option>
                    {questions.map((question) => (
                      <option key={question.id} value={question.id}>
                        {question.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

          <p className="mt-2 text-xs text-ink-muted">
            Save the team to keep this mapping. A response to that form adds its player to this squad once,
            matched on the name, and a jersey that is not 1–99 is left blank rather than refusing the answer.
          </p>
        </fieldset>

        <SaveState error={error} message={message} />
        <div className="flex gap-2">
          <Button type="submit" size="sm" loading={saveTeam.isPending}>
            Save team
          </Button>
        </div>
      </form>

      {team.entry === 'knockout' && (
        <p className="mt-2 text-xs text-ink-muted">
          A seeded level skips the group. The knockout size is the seeded levels plus the qualifiers.
        </p>
      )}

      <ul className="mt-4 flex flex-col divide-y divide-hairline">
        {(team.players ?? []).map((player) => (
          <li key={player.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-ink">{player.full_name}</span>
              {fields.captain && player.is_captain && (
                <span className="text-xs font-semibold uppercase text-orange-600">Captain</span>
              )}
              {fields.role && player.role && <span className="text-xs text-ink-muted">{player.role}</span>}
            </span>
            <span className="flex items-center gap-3">
              {squadNumber(preset, player.jersey_no) && (
                <span className="font-mono text-xs text-ink-muted">
                  {squadNumber(preset, player.jersey_no)}
                </span>
              )}
              <Button size="sm" variant="ghost" onClick={() => removePlayer(player)}>
                Remove
              </Button>
            </span>
          </li>
        ))}
      </ul>

      <PlayerForm teamId={team.id} sport={sport} isOwner={isOwner} />
    </details>
  )
}

function PlacingEditor({ sportId, teams, placements }) {
  const saveMutation = useSavePlacementMutation()
  const deleteMutation = useDeletePlacementMutation()
  const [error, setError] = useState('')

  async function setPlace(place, teamId) {
    setError('')
    const existing = placements.find((row) => Number(row.place) === place)
    try {
      if (!teamId) {
        if (existing) await deleteMutation.mutateAsync(existing.id)
        return
      }
      // Clear both uniqueness conflicts before writing: a team can hold one place, and a place can hold
      // one team. Without this, swapping 1st and 2nd fails on the unique index instead of swapping.
      const conflicts = placements.filter(
        (row) =>
          row.id !== existing?.id &&
          (row.team_id === teamId || Number(row.place) === place),
      )
      for (const row of conflicts) await deleteMutation.mutateAsync(row.id)
      await saveMutation.mutateAsync({
        id: existing?.id ?? crypto.randomUUID(),
        sport_id: sportId,
        team_id: teamId,
        place,
      })
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return (
    <Panel title="Finishing order" description="A placing sport has no fixtures; this is its result.">
      <div className="flex max-w-xl flex-col gap-3">
        {[1, 2, 3, 4, 5].map((place) => {
          const current = placements.find((row) => Number(row.place) === place)
          return (
            <label key={place} className="flex items-center gap-3">
              <span className="w-16 text-sm font-semibold text-ink-muted">{place}.</span>
              <select
                value={current?.team_id ?? ''}
                onChange={(event) => setPlace(place, event.target.value)}
                className="min-h-11 flex-1 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">—</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {teamLabel(team)}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
        <SaveState error={error} />
      </div>
    </Panel>
  )
}

export default function HodSquadsBody({ bundle }) {
  const { user } = useAuth()
  const isOwner = Boolean(useOwnAdminRowQuery(user?.id).data?.is_owner)
  const sports = useMemo(() => bundle?.sports ?? [], [bundle])
  const [sportId, setSportId] = useState(sports[0]?.id ?? null)

  useEffect(() => {
    if (sportId && sports.some((sport) => sport.id === sportId)) return
    setSportId(sports[0]?.id ?? null)
  }, [sports, sportId])

  if (!bundle?.edition) return <Notice>Create the edition on the Edition tab first.</Notice>

  const sport = sports.find((row) => row.id === sportId) ?? null
  const teams = (bundle.teams ?? []).filter((team) => team.sport_id === sportId)
  const placements = (bundle.placements ?? []).filter((row) => row.sport_id === sportId)
  const boardGames = sport ? (bundle.boardGames ?? []).filter((game) => game.sport_id === sport.id) : []

  return (
    <div className="flex flex-col gap-6">
      <SportPicker sports={sports} value={sportId} onChange={setSportId} />

      {sport?.board_games && <BoardGamesPanel sport={sport} teams={teams} games={boardGames} />}

      {sport && !sport.board_games && sport.format?.kind === 'placing' && (
        <PlacingEditor sportId={sport.id} teams={teams} placements={placements} />
      )}

      {sport && !sport.board_games && sport.format?.kind !== 'placing' && (
        <Panel
          title={`${sport.name} squads`}
          description="One team per level. A level already through to the knockout is seeded and skips the group."
        >
          <div className="flex flex-col">
            {LEVELS.map((level) => (
              <LevelTeam
                key={`${sport.id}-${level}-${teams.find((team) => team.level === level)?.id ?? 'none'}`}
                sportId={sport.id}
                level={level}
                team={teams.find((team) => team.level === level) ?? null}
                sport={sport}
                isOwner={isOwner}
              />
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
