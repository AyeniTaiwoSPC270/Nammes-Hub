// Shapes a finished edition for the hall of fame. Nothing is stored: a past edition is already a row, and
// its champion is the top of the overall table the hub already shows. Deriving it here rather than at write
// time means correcting an old result corrects the hall, and an edition that is not over cannot be
// remembered as won.
import { champions } from '../../api/_lib/hodStats.js'
import { matchRules } from '../../api/_lib/hodPresets.js'
import { overallRows } from './hodView'

/**
 * One past edition: who won it, the top three levels, and each sport's champion.
 *
 * `overallTable` always returns all five levels, zeros included, so an edition with no results would
 * otherwise "award" 100 Level the cup. A champion exists only once somebody has a point.
 */
export function hallSummary(bundle) {
  const rows = overallRows(bundle)
  const scored = rows.filter((row) => Number(row.points) > 0)
  const finals = (bundle?.matches ?? []).filter((match) => match.status === 'final')

  return {
    decided: scored.length > 0,
    champion: scored[0] ?? null,
    podium: scored.slice(0, 3),
    sportChampions: champions(bundle, (sport) => matchRules(sport.preset)),
    sportCount: (bundle?.sports ?? []).length,
    matchCount: finals.length,
  }
}

/** "1st" — the hall prints places as words a reader recognises, not as array indices. */
export function ordinal(place) {
  const value = Number(place)
  if (!Number.isInteger(value) || value < 1) return ''
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}
