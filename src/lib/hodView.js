// Shapes one edition bundle for the public screens. Everything here is a read of data already on the
// page: no writes, no Supabase. `applyResults` is the only judge of who qualified and who won, so the
// sport card, the sport page and the overall table cannot disagree.

import { applyResults, describeFormat } from '../../api/_lib/hodFormat.js'
import { isBallotOpen } from '../../api/_lib/hodFan.js'
import { formatScore, matchRules, presetFor } from '../../api/_lib/hodPresets.js'
import { LEVELS, overallTable, teamLabel } from '../../api/_lib/hodStandings.js'
import { formatKickoff } from './hodTime'

export const STAGE_LABELS = {
  group: 'Group',
  quarter: 'Quarter-final',
  semi: 'Semi-final',
  final: 'Final',
  third: 'Third-place match',
}

/** 'Semi-final 1' when a stage has several slots, plain 'Final' when it has one. */
export function stageLabel(stage, slot, count = 2) {
  const base = STAGE_LABELS[stage] ?? stage
  return count > 1 && stage !== 'final' && stage !== 'third' ? `${base} ${slot}` : base
}

export function teamsForSport(bundle, sportId) {
  return (bundle?.teams ?? []).filter((team) => team.sport_id === sportId)
}

export function matchesForSport(bundle, sportId) {
  return (bundle?.matches ?? []).filter((match) => match.sport_id === sportId)
}

export function placementsForSport(bundle, sportId) {
  return (bundle?.placements ?? []).filter((row) => row.sport_id === sportId)
}

/** The sport's shape (halves, boards, sets, maps…), falling back to football for an older row. */
export function sportPreset(sport) {
  return presetFor(sport?.preset)
}

export function sportResults(bundle, sport) {
  return applyResults({
    teams: teamsForSport(bundle, sport.id),
    format: sport.format,
    matches: matchesForSport(bundle, sport.id),
    placements: placementsForSport(bundle, sport.id),
    // The page's table and the bracket's qualifiers read the same scale, whichever sport this is.
    rules: matchRules(sport?.preset),
  })
}

/** The one-line format summary, from the same generator that writes the fixtures. */
export function sportFormatLine(bundle, sport) {
  return describeFormat(sport.format, teamsForSport(bundle, sport.id))
}

/** A level's live/recent match for the strip, newest first. */
export function liveMatches(bundle, now = Date.now(), recentlyFinalMs = 6 * 60 * 60 * 1000) {
  const matches = bundle?.matches ?? []
  const live = matches.filter((match) => match.status === 'live')
  const recent = matches.filter((match) => {
    if (match.status !== 'final' || !match.updated_at) return false
    const at = new Date(match.updated_at).getTime()
    return Number.isFinite(at) && now - at <= recentlyFinalMs
  })
  return [...live, ...recent]
}

/**
 * What a sport card says. `tone` is what the caller colours the line with: live is the only thing that
 * gets the accent, because a page of orange status lines is a page with no status.
 */
export function sportStatus(bundle, sport) {
  const results = sportResults(bundle, sport)
  const matches = matchesForSport(bundle, sport.id)
  const live = matches.find((match) => match.status === 'live')

  if (live) {
    const slots = matches.filter((match) => match.stage === live.stage).length
    return { label: `Live · ${stageLabel(live.stage, live.slot, slots)}`, tone: 'live' }
  }

  if (results.complete) {
    const first = results.placements?.[0]
    const team = first ? teamsForSport(bundle, sport.id).find((row) => row.id === first.team_id) : null
    const winner = team ? teamLabel(team) : null
    if (sport.format?.kind === 'placing') {
      return { label: winner ? `Result · 1st: ${winner}` : 'Result recorded', tone: 'done' }
    }
    if (sport.format?.kind === 'league') {
      return { label: winner ? `League · Winner: ${winner}` : 'League complete', tone: 'done' }
    }
    return { label: winner ? `Final · Winner: ${winner}` : 'Final decided', tone: 'done' }
  }

  const groupMatches = matches.filter((match) => match.stage === 'group')
  const played = groupMatches.filter((match) => match.status === 'final').length
  if (played > 0) {
    return { label: `Group stage · ${played} of ${groupMatches.length} played`, tone: 'pending' }
  }
  if (matches.length > 0) return { label: 'Fixtures set · not started', tone: 'pending' }
  return { label: 'Not started', tone: 'pending' }
}

/** The match a sport page shows first: the live one, else the next kick-off, else the final. */
export function headlineMatch(bundle, sport) {
  const matches = matchesForSport(bundle, sport.id)
  const live = matches.find((match) => match.status === 'live')
  if (live) return live
  const upcoming = matches
    .filter((match) => match.status === 'scheduled' && match.starts_at)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
  if (upcoming.length > 0) return upcoming[0]
  return matches.find((match) => match.stage === 'final') ?? null
}

/** The overall cup table: placement points across every sport that has a finishing order. */
export function overallRows(bundle) {
  if (!bundle?.edition) return []
  const placementsBySport = {}
  for (const sport of bundle.sports ?? []) {
    placementsBySport[sport.id] = sportResults(bundle, sport).placements
  }
  return overallTable({
    levels: LEVELS,
    sports: bundle.sports ?? [],
    placementsBySport,
    points: bundle.edition.placement_points,
  })
}

/**
 * The matches whose POTM ballot a visitor can actually vote in: final, not revealed, deadline ahead. The vote
 * handler checks the same three things, so a link here is never a button that ends in "voting has closed".
 */
export function openBallotMatchIds(ballots = [], matches = [], now = Date.now()) {
  const finalIds = new Set(matches.filter((match) => match.status === 'final').map((match) => match.id))
  return new Set(
    ballots
      .filter((ballot) => finalIds.has(ballot.match_id) && isBallotOpen(ballot, now))
      .map((ballot) => ballot.match_id),
  )
}

/** A match as one line of text, for a share card and a screen reader. */
export function matchScoreLine(match) {
  if (!match || match.home_score == null) return 'Score to follow'
  const pens = match.home_pens != null && match.away_pens != null
    ? ` (${match.home_pens}–${match.away_pens} pens)`
    : ''
  // Chess is 3.5-1.5, so the scoreline goes through the one formatter rather than printing the raw number.
  return `${formatScore(match.home_score)} – ${formatScore(match.away_score)}${pens}`
}

export function matchKickoffLine(match) {
  return match?.starts_at ? formatKickoff(match.starts_at) : 'Kick-off TBC'
}
