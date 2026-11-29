import { compareMatches } from '../../../api/_lib/hodFormat.js'
import { clockState } from '../../../api/_lib/hodClock.js'
import { STAGE_LABELS, stageLabel } from '../../lib/hodView'

const PLURALS = {
  group: 'Group matches',
  quarter: 'Quarter-finals',
  semi: 'Semi-finals',
  final: 'Final',
  third: 'Third-place match',
}
import MatchRow from './MatchRow'
import ShareResult from './ShareResult'

/**
 * Fixtures grouped by stage. The stage order is the tournament's (group, quarter, semi, third, final),
 * not kick-off order: a list that sorts by time puts the final before a postponed group match and
 * reads as if the tournament is over.
 *
 * Every row links to the match centre — lineups, the scoring timeline and the vote live there — because a
 * fixture list that only shows a score makes a visitor guess whether there is anything more to see.
 *
 * A league sport's only stage is `group` in the data; calling that section "Group matches" implies a knockout
 * that does not exist, so the sport's format names it.
 */
function groupTitle(stage, count, sport) {
  if (stage === 'group' && sport?.format?.kind === 'league') return 'League matches'
  return count > 1 ? PLURALS[stage] ?? STAGE_LABELS[stage] : STAGE_LABELS[stage]
}

function rowStageLabel(match, count, sport) {
  if (match.stage === 'group' && sport?.format?.kind === 'league') return 'League'
  return stageLabel(match.stage, match.slot, count)
}
export default function FixtureList({
  matches,
  teamsById,
  edition,
  sport,
  emptyText,
  potmByMatch,
  predictBase,
  voteOpen,
}) {
  const sorted = [...matches].sort(compareMatches)
  if (sorted.length === 0) {
    return <p className="rounded-lg border border-hairline bg-surface-low px-5 py-8 text-sm text-ink-muted">{emptyText}</p>
  }

  const groups = []
  for (const match of sorted) {
    let group = groups.find((entry) => entry.stage === match.stage)
    if (!group) {
      group = { stage: match.stage, matches: [] }
      groups.push(group)
    }
    group.matches.push(match)
  }

  return (
    <div className="flex flex-col gap-7">
      {groups.map((group) => {
        const count = group.matches.length
        return (
          <section key={group.stage}>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600">
              {groupTitle(group.stage, count, sport)}
            </h3>
            <div className="flex flex-col gap-3">
              {group.matches.map((match) => {
                const home = teamsById.get(match.home_team_id)
                const away = teamsById.get(match.away_team_id)
                const decided = match.status === 'final' && match.home_score != null
                return (
                  <MatchRow
                    key={match.id}
                    match={match}
                    home={home}
                    away={away}
                    sport={sport}
                    stageText={rowStageLabel(match, count, sport)}
                    clockLabel={clockState({ match, sport }).shortLabel}
                    matchTo={`/hod-games/match/${match.id}`}
                    potm={potmByMatch?.get(match.id)?.display_name ?? null}
                    predictTo={predictBase && match.status === 'scheduled' ? `${predictBase}#${match.id}` : null}
                    voteTo={voteOpen?.has(match.id) ? `/hod-games/vote/${match.id}` : null}
                    share={
                      decided && home && away && edition && sport ? (
                        <ShareResult
                          edition={edition}
                          sport={sport}
                          match={match}
                          home={home}
                          away={away}
                        />
                      ) : null
                    }
                  />
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
