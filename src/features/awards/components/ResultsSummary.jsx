import { buildTallyFromCounts } from '../../../data/awardVotes'
import { shareOrDownloadCard } from '../../../lib/shareCard'

async function handleDownloadWinnerCard(categoryId, winnerName) {
  try {
    await shareOrDownloadCard(
      `/api/award-card?type=winner&categoryId=${categoryId}`,
      `${winnerName.replace(/\s+/g, '-')}-winner-card.png`,
      `${winnerName} — Winner`,
    )
  } catch {
    // Silently ignored here since ResultsSummary has no toast context wired in;
    // the download simply won't start, which is visible to the user directly.
  }
}

export default function ResultsSummary({ categories, nomineesByCategory, tallyRows }) {
  return (
    <div className="flex flex-col gap-5">
      {categories.map((category) => {
        const nominees = nomineesByCategory[category.id] || []
        const categoryRows = tallyRows.filter((r) => r.category_id === category.id)
        const tally = buildTallyFromCounts(categoryRows, nominees)
        const totalVotes = tally.reduce((sum, t) => sum + t.count, 0)
        const max = Math.max(...tally.map((t) => t.count), 1)
        const winner = tally.length > 0 && tally[0].count > 0 ? tally[0] : null

        return (
          <div key={category.id} className="rounded-lg border border-hairline bg-surface p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-ink-900">{category.title}</h3>
              <span className="rounded-full bg-surface-low px-2.5 py-1 text-xs text-ink-muted">
                {totalVotes} vote{totalVotes === 1 ? '' : 's'}
              </span>
            </div>

            {winner && (
              <div className="mt-3 flex flex-col gap-3 rounded-lg bg-orange-100 p-3 dark:bg-brand-orange/15 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-hairline bg-surface">
                    {winner.nominee.photo_url ? (
                      <img src={winner.nominee.photo_url} loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-ink-muted">
                        <span className="material-symbols-outlined text-2xl">person</span>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className="w-fit rounded bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[.05em] text-white">
                      Winner
                    </span>
                    <span className="mt-0.5 font-bold text-ink-900">{winner.nominee.name}</span>
                  </div>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <div className="text-left sm:text-right">
                    <span className="block font-bold text-orange-600">
                      {winner.count} vote{winner.count === 1 ? '' : 's'}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {totalVotes ? Math.round((winner.count / totalVotes) * 100) : 0}% share
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadWinnerCard(category.id, winner.nominee.name)}
                    className="inline-flex items-center gap-1 rounded-md bg-surface px-2.5 py-1.5 text-xs font-semibold text-brand shadow-sm hover:bg-hairline/30"
                  >
                    <span className="material-symbols-outlined text-sm">download</span>
                    Download result card
                  </button>
                </div>
              </div>
            )}

            {tally.length === 0 ? (
              <p className="mt-4 text-sm text-ink-muted">No nominees for this category.</p>
            ) : (
              <div className="mt-4 flex flex-col gap-2.5">
                {tally.map(({ nominee, count }, i) => (
                  <div key={nominee.id} className="flex items-center gap-3">
                    <span className="w-4 shrink-0 text-xs font-bold text-ink-muted">{i + 1}</span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-hairline bg-surface-low">
                      {nominee.photo_url ? (
                        <img src={nominee.photo_url} loading="lazy" decoding="async" alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-ink-muted">
                          <span className="material-symbols-outlined text-base">person</span>
                        </span>
                      )}
                    </div>
                    <span className="w-24 shrink-0 truncate text-sm text-ink" title={nominee.name}>{nominee.name}</span>
                    <div className="h-2.5 flex-1 rounded-full bg-hairline">
                      <div className="h-2.5 rounded-full bg-green-700" style={{ width: `${(count / max) * 100}%` }} />
                    </div>
                    <span className="w-6 shrink-0 text-right font-mono text-xs text-ink-muted">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
