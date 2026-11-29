// Facts for the HOD Games Stats, Players and Awards pages, derived from the edition bundle plus the
// two streams that do not live on it: match events (who scored) and POTM winners (who the fans picked).
//
// Pure: no `window`, no Supabase client, no Node built-ins. `src/` imports it by relative path, and
// every number on those pages is computed here so the pages cannot disagree with each other.

import { formatScore } from './hodPresets.js'
import { applyResults } from './hodFormat.js'
import { teamLabel } from './hodStandings.js'

// A penalty is still a goal; an own goal is credited to the opposition by the event's `team_id` and is
// deliberately not a scorer's goal — the player who put it in did not score for their own level.
const GOAL_KINDS = new Set(['goal', 'penalty'])

/** Every player in the edition with their level, sport and the totals the pages show. */
export function playerRows(bundle, { events = [], winners = [] } = {}) {
  const rows = []
  const byId = new Map()
  for (const team of bundle?.teams ?? []) {
    const sport = (bundle?.sports ?? []).find((row) => row.id === team.sport_id) ?? null
    for (const player of team.players ?? []) {
      const row = {
        player,
        team,
        sport,
        level: team.level,
        goals: 0,
        yellow: 0,
        red: 0,
        potm: 0,
      }
      rows.push(row)
      byId.set(player.id, row)
    }
  }

  for (const event of events) {
    if (!event?.player_id) continue
    const row = byId.get(event.player_id)
    if (!row) continue
    if (GOAL_KINDS.has(event.kind)) row.goals += 1
    else if (event.kind === 'yellow') row.yellow += 1
    else if (event.kind === 'red') row.red += 1
  }

  for (const winner of winners) {
    if (!winner?.player_id) continue
    const row = byId.get(winner.player_id)
    if (row) row.potm += 1
  }

  return rows
}

/** The player table a sport's page shows: goals first, then the cleaner disciplinary record. */
export function sortPlayers(rows, { sportId } = {}) {
  return [...rows]
    .filter((row) => !sportId || row.sport?.id === sportId)
    .filter((row) => row.goals > 0 || row.yellow > 0 || row.red > 0 || row.potm > 0)
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        b.potm - a.potm ||
        a.yellow + a.red * 2 - (b.yellow + b.red * 2) ||
        a.player.full_name.localeCompare(b.player.full_name),
    )
}

/** The single leading scorer of the edition, or null when nobody has scored. */
export function topScorer(rows) {
  return sortPlayers(rows)[0] ?? null
}

/** Players with the most POTM wins — the fan-voted award, not a performance one. */
export function potmLeaders(rows, limit = 5) {
  return [...rows]
    .filter((row) => row.potm > 0)
    .sort((a, b) => b.potm - a.potm || a.player.full_name.localeCompare(b.player.full_name))
    .slice(0, limit)
}

function marginOf(match) {
  return Math.abs(Number(match.home_score) - Number(match.away_score))
}

function totalOf(match) {
  return Number(match.home_score) + Number(match.away_score)
}

/**
 * The records a sport can actually claim. A best-of-five volleyball match is 3-2 whatever the set
 * scores, so "highest scoring" is only meaningful for a sport that accumulates points; for the
 * segmentsWon sports it is the tightest series instead. The caller gets both lists and renders the
 * one its sport has.
 */
export function sportRecords(bundle, sportId, limit = 3) {
  const sport = (bundle?.sports ?? []).find((row) => row.id === sportId) ?? null
  const teams = new Map(
    (bundle?.teams ?? []).filter((team) => team.sport_id === sportId).map((team) => [team.id, team]),
  )
  const final = (bundle?.matches ?? []).filter(
    (match) => match.sport_id === sportId && match.status === 'final' && match.home_score != null && match.away_score != null,
  )

  const biggest = [...final]
    .filter((match) => marginOf(match) > 0)
    .sort((a, b) => marginOf(b) - marginOf(a) || totalOf(b) - totalOf(a))
    .slice(0, limit)
    .map((match) => ({
      match,
      label: `${teamLabel(teams.get(match.home_team_id))} ${formatScore(match.home_score)}–${formatScore(match.away_score)} ${teamLabel(teams.get(match.away_team_id))}`,
      value: marginOf(match),
      kind: 'margin',
    }))

  const highest = [...final]
    .sort((a, b) => totalOf(b) - totalOf(a) || marginOf(b) - marginOf(a))
    .slice(0, limit)
    .map((match) => ({
      match,
      label: `${teamLabel(teams.get(match.home_team_id))} ${formatScore(match.home_score)}–${formatScore(match.away_score)} ${teamLabel(teams.get(match.away_team_id))}`,
      value: totalOf(match),
      kind: 'total',
    }))

  // A match with no result has no records; saying "no records yet" is better than inventing one.
  return { sport, biggest, highest, played: final.length }
}

/**
 * The per-sport finishing order, which is what the automatic awards and the level leaderboards read.
 * Reuses `applyResults` so the champion on the awards page is the champion on the sport page.
 */
export function sportFinishingOrder(bundle, sport, rules) {
  const results = applyResults({
    teams: (bundle?.teams ?? []).filter((team) => team.sport_id === sport.id),
    format: sport.format,
    matches: (bundle?.matches ?? []).filter((match) => match.sport_id === sport.id),
    placements: (bundle?.placements ?? []).filter((row) => row.sport_id === sport.id),
    rules,
  })
  return results.placements ?? []
}

/** The champion of each sport, skipping sports that have not been decided. */
export function champions(bundle, rulesForSport) {
  const rows = []
  for (const sport of bundle?.sports ?? []) {
    const placements = sportFinishingOrder(bundle, sport, rulesForSport(sport))
    const first = placements.find((row) => Number(row.place) === 1)
    if (!first) continue
    const team = (bundle?.teams ?? []).find((row) => row.id === first.team_id) ?? null
    rows.push({ sport, team, label: teamLabel(team) })
  }
  return rows
}

/** A one-line summary of the fan league for the stats page. */
export function fanSummary(leaderboard = []) {
  const entrants = leaderboard.length
  const scored = leaderboard.filter((row) => Number(row.points) > 0)
  const best = [...leaderboard].sort((a, b) => Number(b.points) - Number(a.points) || Number(b.exacts) - Number(a.exacts))[0] ?? null
  const exacts = leaderboard.reduce((sum, row) => sum + Number(row.exacts ?? 0), 0)
  return { entrants, scored: scored.length, best, exacts }
}
