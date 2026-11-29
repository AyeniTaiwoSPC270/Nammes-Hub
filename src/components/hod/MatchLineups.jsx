import { representativeNoun, squadFields, squadNumber } from '../../../api/_lib/hodPresets.js'
import { teamLabel } from '../../../api/_lib/hodStandings.js'

/**
 * Both squads. The register (Squads tab) is the lineup: the department's teams are small enough that the whole
 * squad is the team sheet, and a per-match eleven would be another screen to fill at a venue where nobody has
 * the time.
 *
 * The numbers and the captain badge follow the sport's preset, so a chess level shows its boards rather than
 * five jersey numbers it never had.
 */
export default function MatchLineups({ home, away, sport }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Squad team={home} sport={sport} />
      <Squad team={away} sport={sport} />
    </div>
  )
}

function Squad({ team, sport }) {
  const players = team?.players ?? []
  const preset = sport?.preset
  const fields = squadFields(preset)
  return (
    <section className="rounded-lg border border-hairline bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-ink-900">{team ? teamLabel(team) : 'TBD'}</h3>
        <span className="text-xs text-ink-muted">
          {players.length} {representativeNoun(preset, players.length)}
        </span>
      </div>
      {players.length === 0 ? (
        <p className="mt-2 text-xs text-ink-muted">Squad not listed yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-hairline">
          {players.map((player) => {
            const number = squadNumber(preset, player.jersey_no)
            return (
              <li key={player.id} className="flex items-center gap-2 py-1.5 text-sm">
                {number && <span className="w-14 shrink-0 font-mono text-xs text-ink-muted">{number}</span>}
                <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{player.full_name}</span>
                {fields.role && player.role && (
                  <span className="shrink-0 text-xs text-ink-muted">{player.role}</span>
                )}
                {fields.captain && player.is_captain && (
                  <span className="shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[.05em] text-orange-600">
                    C
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
