/**
 * One expandable section per level. `<details>` rather than a stateful accordion: it is keyboard and
 * find-in-page friendly for free, and a squad list is not a wizard.
 */
export default function SquadList({ teams }) {
  const sorted = [...teams].sort((a, b) => a.level - b.level)
  if (sorted.length === 0) {
    return <p className="text-sm text-ink-muted">No squads have been entered yet.</p>
  }

  return (
    <div className="divide-y divide-hairline">
      {sorted.map((team) => {
        const players = team.players ?? []
        return (
          <details key={team.id} className="group py-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 text-sm font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-base text-ink-muted transition-transform group-open:rotate-90"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
                {team.name || `${team.level} Level`}
                {team.entry === 'knockout' && (
                  <span className="rounded-full bg-orange-100 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[.03em] text-orange-600">
                    Seeded
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs font-normal text-ink-muted">
                {players.length} {players.length === 1 ? 'player' : 'players'}
              </span>
            </summary>

            {players.length === 0 ? (
              <p className="pb-3 pl-6 text-sm text-ink-muted">No players listed.</p>
            ) : (
              <ul className="flex flex-col gap-1 pb-3 pl-6">
                {players.map((player) => (
                  <li key={player.id} className="flex items-center justify-between gap-3 text-sm text-ink">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{player.full_name}</span>
                      {player.is_captain && (
                        <span className="shrink-0 rounded-full bg-surface-low px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[.03em] text-ink-muted">
                          Captain
                        </span>
                      )}
                      {player.role && <span className="shrink-0 text-xs text-ink-muted">{player.role}</span>}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-ink-muted">
                      {player.jersey_no != null ? `#${player.jersey_no}` : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )
      })}
    </div>
  )
}
