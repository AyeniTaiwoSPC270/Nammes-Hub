import { formatScore } from '../../../../api/_lib/hodPresets.js'
import { TeamName } from '../HodPrimitives'
import { MissingDetail, SportPanel } from './SportShell'

/**
 * Call of Duty is a best-of-five map series. The scoreline is maps won; the round score per map is the detail
 * that says whether a 3-0 was three walkovers or three 6-5s. Halves and legs do not exist here.
 */
export default function CodMapSeries({ ctx }) {
  const { headline, home, away, segmentsFor } = ctx
  if (!headline) {
    return (
      <SportPanel title="Map series" note="Best of 5">
        <MissingDetail>No series has been scheduled yet.</MissingDetail>
      </SportPanel>
    )
  }

  const maps = segmentsFor(headline.id)
  const homeMaps = maps.filter((map) => Number(map.home) > Number(map.away)).length
  const awayMaps = maps.filter((map) => Number(map.away) > Number(map.home)).length

  return (
    <SportPanel title="Map series" note={`${homeMaps}–${awayMaps} in maps`}>
      <div className="flex items-center justify-between gap-3 text-sm font-bold text-ink-900">
        <span className="min-w-0 truncate">
          <TeamName team={home} />
        </span>
        <span className="font-display text-xl tabular-nums">
          {formatScore(headline.home_score)} – {formatScore(headline.away_score)}
        </span>
        <span className="min-w-0 truncate text-right">
          <TeamName team={away} />
        </span>
      </div>

      {maps.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Map scores have not been entered.</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {maps.map((map) => {
            const homeWon = Number(map.home) > Number(map.away)
            return (
              <div
                key={map.segment_no}
                className={[
                  'rounded-md border px-2 py-2 text-center',
                  homeWon ? 'border-orange-500 bg-orange-100' : 'border-hairline bg-surface-low',
                ].join(' ')}
              >
                <span className="block text-[11px] font-semibold uppercase tracking-[.04em] text-ink-muted">
                  Map {map.segment_no}
                </span>
                <span className="block font-mono text-sm font-bold tabular-nums text-ink-900">
                  {formatScore(map.home)}–{formatScore(map.away)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </SportPanel>
  )
}
