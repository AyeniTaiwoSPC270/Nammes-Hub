import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Button from '../../../../components/ui/Button'
import { SkeletonTable } from '../../../../components/ui/Skeleton'
import {
  HOD_FAN_QUERY_KEY,
  deleteNominee,
  deleteWriteInGroup,
  promoteWriteIn,
  renameEntrant,
  revealBallot,
  setBallotLiveTally,
  savePhotoUrl,
  setBallotDeadline,
  setEntrantHidden,
  useFansAdminQuery,
  useLeaderboardQuery,
} from '../../../../data/hodFan'
import {
  useAdminCommentsQuery,
  useDeleteCommentMutation,
  useSetCommentHiddenMutation,
} from '../../../../data/hodComments'
import { normaliseWriteIn } from '../../../../../api/_lib/hodFan.js'
import { teamLabel } from '../../../../../api/_lib/hodStandings.js'
import { stageLabel } from '../../../../lib/hodView'
import {
  formatDateTimeLocal,
  formatKickoff,
  lagosDayKey,
  lagosInputToIso,
} from '../../../../lib/hodTime'
import { Notice, Panel, SaveState } from './HodAdminPanels'

/** The folder the media team drops a match's photos into, named so the public link is guessable by nobody. */
function folderName(match, sport, home, away) {
  const year = (lagosDayKey(match.starts_at) ?? '').slice(0, 4) || '2026'
  const date = lagosDayKey(match.starts_at) ?? 'TBC'
  const stage = `${match.stage}-${match.slot}`
  const levels = `${home?.level ?? 'TBD'}-v-${away?.level ?? 'TBD'}`
  return `HODG-${year}_${date}_${sport?.slug ?? 'sport'}_${stage}_${levels}`
}

function useFanAction() {
  const queryClient = useQueryClient()
  const [state, setState] = useState({ error: '', message: '' })
  const [busy, setBusy] = useState('')

  async function run(key, action, message) {
    setBusy(key)
    setState({ error: '', message: '' })
    try {
      await action()
      await queryClient.invalidateQueries({ queryKey: HOD_FAN_QUERY_KEY })
      setState({ error: '', message })
    } catch (error) {
      setState({ error: error.message, message: '' })
    } finally {
      setBusy('')
    }
  }

  return { ...state, busy, run }
}

function BallotCard({ ballot, match, sport, home, away, data, action }) {
  const nominees = data.nominees.filter((row) => row.match_id === match.id)
  const votes = data.votes.filter((row) => row.match_id === match.id)
  const [deadline, setDeadline] = useState(formatDateTimeLocal(ballot.closes_at))
  const [writeInName, setWriteInName] = useState('')

  const counts = new Map()
  for (const vote of votes) {
    if (vote.nominee_id) counts.set(vote.nominee_id, (counts.get(vote.nominee_id) ?? 0) + 1)
  }

  const writeIns = []
  for (const vote of votes) {
    if (!vote.write_in_name) continue
    const key = normaliseWriteIn(vote.write_in_name)
    let group = writeIns.find((entry) => entry.key === key)
    if (!group) {
      group = { key, name: vote.write_in_name.trim(), votes: 0 }
      writeIns.push(group)
    }
    group.votes += 1
  }
  writeIns.sort((a, b) => b.votes - a.votes)

  const voteLink =
    typeof window === 'undefined' ? '' : `${window.location.origin}/hod-games/vote/${match.id}`

  return (
    <article className="rounded-lg border border-hairline bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ink-900">
            {home ? teamLabel(home) : 'TBD'} v {away ? teamLabel(away) : 'TBD'}
          </h3>
          <p className="text-xs text-ink-muted">
            {sport?.name ? `${sport.name} · ` : ''}
            {stageLabel(match.stage, match.slot)} · {formatKickoff(match.starts_at)}
          </p>
        </div>
        <span
          className={[
            'rounded-full px-2.5 py-0.5 font-mono text-xs font-medium uppercase tracking-[.03em]',
            ballot.revealed_at ? 'bg-success-bg text-success' : 'bg-surface-low text-ink-muted',
          ].join(' ')}
        >
          {ballot.revealed_at ? 'Revealed' : ballot.live_tally ? 'Live count' : 'Open'}
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Shortlist</p>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {nominees.length === 0 && <li className="text-ink-muted">No nominees yet.</li>}
            {nominees.map((nominee) => (
              <li key={nominee.id} className="flex items-center justify-between gap-2">
                <span className="text-ink-900">
                  {nominee.display_name}{' '}
                  <span className="font-mono text-xs text-ink-muted">{counts.get(nominee.id) ?? 0}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    action.run(
                      `nominee-${nominee.id}`,
                      () => deleteNominee(nominee.id),
                      'Nominee removed. Their votes go with them.',
                    )
                  }
                  disabled={action.busy === `nominee-${nominee.id}`}
                  className="text-xs font-semibold text-danger hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Write-ins</p>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {writeIns.length === 0 && <li className="text-ink-muted">No write-ins.</li>}
            {writeIns.map((group) => (
              <li key={group.key} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink-900">
                  {group.name} <span className="font-mono text-xs text-ink-muted">{group.votes}</span>
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      action.run(
                        `promote-${group.key}`,
                        () => promoteWriteIn(match.id, group.name),
                        `“${group.name}” is now a nominee.`,
                      )
                    }
                    disabled={action.busy === `promote-${group.key}`}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Promote
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      action.run(
                        `delete-${group.key}`,
                        () => deleteWriteInGroup(match.id, group.name, data.votes),
                        'Junk votes removed.',
                      )
                    }
                    disabled={action.busy === `delete-${group.key}`}
                    className="text-xs font-semibold text-danger hover:underline"
                  >
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-hairline pt-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Closes (Lagos)</span>
          <input
            type="datetime-local"
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
            className="min-h-10 rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-sm text-ink"
          />
        </label>
        <Button
          size="sm"
          variant="secondary"
          loading={action.busy === 'deadline'}
          onClick={() =>
            action.run('deadline', () => setBallotDeadline(match.id, lagosInputToIso(deadline)), 'Closing time saved.')
          }
        >
          Save time
        </Button>
        <Button
          size="sm"
          variant="secondary"
          loading={action.busy === 'live'}
          onClick={() =>
            action.run(
              'live',
              () => setBallotLiveTally(match.id, !ballot.live_tally),
              ballot.live_tally ? 'The count is hidden until the reveal again.' : 'Voters can see the count while the ballot is open.',
            )
          }
        >
          {ballot.live_tally ? 'Hide live count' : 'Show live count'}
        </Button>
        <Button
          size="sm"
          loading={action.busy === 'reveal'}
          onClick={() => action.run('reveal', () => revealBallot(match.id, !ballot.revealed_at), ballot.revealed_at ? 'Result hidden again.' : 'Result revealed.')}
        >
          {ballot.revealed_at ? 'Hide result' : 'Reveal result'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigator.clipboard?.writeText(voteLink)}
        >
          Copy vote link
        </Button>
        <a href={voteLink} target="_blank" rel="noreferrer noopener" className="text-xs font-semibold text-brand hover:underline">
          Open
        </a>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Add a write-in as a nominee</span>
          <input
            type="text"
            value={writeInName}
            maxLength={60}
            placeholder="Player’s name"
            onChange={(event) => setWriteInName(event.target.value)}
            className="min-h-10 rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink"
          />
        </label>
        <Button
          size="sm"
          variant="secondary"
          disabled={!writeInName.trim()}
          onClick={() =>
            action.run(
              'promote-manual',
              async () => {
                await promoteWriteIn(match.id, writeInName.trim())
                setWriteInName('')
              },
              'Added to the shortlist.',
            )
          }
        >
          Add &amp; merge
        </Button>
      </div>
    </article>
  )
}

function EntrantRow({ entrant, action }) {
  const [nickname, setNickname] = useState(entrant.nickname)
  return (
    <tr className="border-b border-hairline">
      <td className="px-3 py-3">
        <input
          type="text"
          value={nickname}
          maxLength={20}
          onChange={(event) => setNickname(event.target.value)}
          className="min-h-9 w-full max-w-[180px] rounded-md border border-hairline bg-surface px-2.5 py-1 text-sm text-ink"
        />
      </td>
      <td className="px-3 py-3 text-sm text-ink-muted">{entrant.level} Level</td>
      <td className="px-3 py-3 text-sm text-ink-muted">{entrant.hidden ? 'Hidden' : 'Visible'}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => action.run(`rename-${entrant.id}`, () => renameEntrant(entrant.id, nickname), 'Nickname saved.')}
            disabled={nickname === entrant.nickname}
            className="text-xs font-semibold text-brand hover:underline disabled:text-ink-muted"
          >
            Save name
          </button>
          <button
            type="button"
            onClick={() => action.run(`hide-${entrant.id}`, () => setEntrantHidden(entrant.id, !entrant.hidden), entrant.hidden ? 'Entry visible again.' : 'Entry hidden.')}
            className="text-xs font-semibold text-danger hover:underline"
          >
            {entrant.hidden ? 'Show' : 'Hide'}
          </button>
        </div>
      </td>
    </tr>
  )
}

function PhotoRow({ match, sport, home, away, action }) {
  const [url, setUrl] = useState(match.photo_url ?? '')
  const folder = folderName(match, sport, home, away)

  return (
    <tr className="border-b border-hairline">
      <td className="px-3 py-3 text-sm font-semibold text-ink-900">
        {home ? teamLabel(home) : 'TBD'} v {away ? teamLabel(away) : 'TBD'}
        <span className="block text-xs font-normal text-ink-muted">
          {sport?.name ? `${sport.name} · ` : ''}
          {stageLabel(match.stage, match.slot)}
        </span>
      </td>
      <td className="px-3 py-3 font-mono text-xs text-ink-muted">{folder}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={url}
            placeholder="https://drive.google.com/…"
            onChange={(event) => setUrl(event.target.value)}
            className="min-h-9 w-full max-w-[320px] rounded-md border border-hairline bg-surface px-2.5 py-1 text-sm text-ink"
          />
          <Button
            size="sm"
            variant="secondary"
            loading={action.busy === `photo-${match.id}`}
            onClick={() => action.run(`photo-${match.id}`, () => savePhotoUrl(match.id, url), 'Photo link saved.')}
          >
            Save
          </Button>
        </div>
      </td>
    </tr>
  )
}

/**
 * Comment moderation. Hiding is reversible and leaves the comment readable by its author with a note, which
 * is why it is a column rather than a delete; deleting is the permanent action.
 */
function CommentsPanel({ bundle, matchesById }) {
  const matchIds = (bundle?.matches ?? []).map((match) => match.id)
  const query = useAdminCommentsQuery(matchIds)
  const hideMutation = useSetCommentHiddenMutation()
  const deleteMutation = useDeleteCommentMutation()
  const comments = query.data ?? []

  return (
    <Panel
      title="Comments"
      description="Student comments on this edition's fixtures. Hiding keeps the row — the author still sees it, with a note — so it can be undone."
    >
      {query.isLoading ? (
        <p className="text-sm text-ink-muted">Loading comments…</p>
      ) : query.isError ? (
        <p className="text-sm text-danger">Comments could not be loaded.</p>
      ) : comments.length === 0 ? (
        <Notice>No comments yet.</Notice>
      ) : (
        <ul className="flex flex-col gap-2">
          {comments.map((comment) => {
            const match = matchesById.get(comment.match_id)
            return (
              <li key={comment.id} className="rounded-md border border-hairline bg-surface px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-[.05em] text-ink-muted">
                    {match ? `${stageLabel(match.stage, match.slot)} · ${formatKickoff(match.starts_at)}` : 'Fixture'}
                    {comment.hidden && <span className="ml-2 text-danger">hidden</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => hideMutation.mutate({ id: comment.id, hidden: !comment.hidden })}
                      className="text-xs font-semibold text-brand hover:underline"
                    >
                      {comment.hidden ? 'Unhide' : 'Hide'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(comment.id)}
                      className="text-xs font-semibold text-danger hover:underline"
                    >
                      Delete
                    </button>
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-ink">{comment.body}</p>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

export default function HodFansBody({ bundle, editionId }) {
  const admin = useFansAdminQuery(editionId)
  const potmAction = useFanAction()
  const leagueAction = useFanAction()
  const photoAction = useFanAction()
  const board = useLeaderboardQuery(editionId)

  if (!bundle?.edition) return <Notice>Create the edition on the Edition tab first.</Notice>
  if (admin.isLoading) return <SkeletonTable columns={4} rows={4} />
  if (admin.isError) return <Notice tone="danger">{admin.error.message}</Notice>

  const data = admin.data ?? { ballots: [], nominees: [], votes: [], entrants: [], teams: [] }
  const teamsById = new Map((bundle.teams ?? []).map((team) => [team.id, team]))
  const sportsById = new Map((bundle.sports ?? []).map((sport) => [sport.id, sport]))
  const matchesById = new Map((bundle.matches ?? []).map((match) => [match.id, match]))
  const ballots = [...data.ballots].sort((a, b) => {
    const left = matchesById.get(a.match_id)
    const right = matchesById.get(b.match_id)
    return String(left?.starts_at ?? '').localeCompare(String(right?.starts_at ?? ''))
  })
  const undated = (bundle.matches ?? []).filter((match) => !match.starts_at && match.status === 'scheduled')

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title="Player of the Match"
        description="Nominees are created on the Desk when a match goes final. Moderate the shortlist and write-ins here."
      >
        <SaveState error={potmAction.error} message={potmAction.message} />
        {ballots.length === 0 ? (
          <Notice>No ballot has been opened yet. Mark a match final on the Desk and nominate its players.</Notice>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {ballots.map((ballot) => {
              const match = matchesById.get(ballot.match_id)
              if (!match) return null
              return (
                <BallotCard
                  key={ballot.match_id}
                  ballot={ballot}
                  match={match}
                  sport={sportsById.get(match.sport_id)}
                  home={teamsById.get(match.home_team_id)}
                  away={teamsById.get(match.away_team_id)}
                  data={data}
                  action={potmAction}
                />
              )
            })}
          </div>
        )}
      </Panel>

      <Panel
        title="Prediction league"
        description="Hide a rude nickname or rename it. Scores are never edited here — they come from the fixtures."
      >
        {undated.length > 0 && (
          <Notice tone="warning">
            {undated.length} scheduled {undated.length === 1 ? 'fixture has' : 'fixtures have'} no start time, so
            their predictions stay open until the match is marked live. Give them a time on the Fixtures tab.
          </Notice>
        )}

        {board.data?.length > 0 && (
          <div className="nm-table-wrap mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  {['#', 'Nickname', 'Level', 'Points', 'Exact', 'Played'].map((heading, index) => (
                    <th
                      key={heading}
                      className={[
                        'border-b border-hairline bg-surface-low px-3 py-2 text-xs font-semibold uppercase tracking-[.05em] text-ink',
                        index >= 3 ? 'text-right' : 'text-left',
                      ].join(' ')}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(board.data ?? []).map((row) => (
                  <tr key={`${row.position}:${row.nickname}`} className="border-b border-hairline">
                    <td className="px-3 py-2 font-mono text-ink-muted">{row.position}</td>
                    <td className="px-3 py-2 font-semibold text-ink-900">{row.nickname}</td>
                    <td className="px-3 py-2 text-ink-muted">{row.level} Level</td>
                    <td className="px-3 py-2 text-right font-display font-bold tabular-nums text-ink-900">{row.points}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink">{row.exacts}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-muted">{row.played}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Entries</p>
          {(data.entrants ?? []).length === 0 ? (
            <p className="mt-1 text-sm text-ink-muted">Nobody has entered yet.</p>
          ) : (
            <div className="nm-table-wrap mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {(data.entrants ?? []).map((entrant) => (
                    <EntrantRow key={entrant.id} entrant={entrant} action={leagueAction} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <SaveState error={leagueAction.error} message={leagueAction.message} />
      </Panel>

      <CommentsPanel bundle={bundle} matchesById={matchesById} />

      <Panel
        title="Photos"
        description="One album link per fixture. The public row opens it in a new tab; nothing is uploaded here."
      >
        <p className="mb-3 rounded-md border border-hairline bg-surface-low px-3 py-2 font-mono text-xs text-ink-muted">
          Folder: HODG-&lt;year&gt;_&lt;YYYY-MM-DD&gt;_&lt;sport-slug&gt;_&lt;stage&gt;-&lt;slot&gt;_&lt;home-level&gt;-v-&lt;away-level&gt;
        </p>
        {matchesById.size === 0 ? (
          <Notice>No fixtures yet.</Notice>
        ) : (
          <div className="nm-table-wrap overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {(bundle.matches ?? []).map((match) => (
                  <PhotoRow
                    key={match.id}
                    match={match}
                    sport={sportsById.get(match.sport_id)}
                    home={teamsById.get(match.home_team_id)}
                    away={teamsById.get(match.away_team_id)}
                    action={photoAction}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <SaveState error={photoAction.error} message={photoAction.message} />
      </Panel>
    </div>
  )
}
