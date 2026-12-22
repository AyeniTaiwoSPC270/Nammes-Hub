import { useState } from 'react'
import Button from '../../../components/ui/Button'
import { useAllSeasonsQuery } from '../../../data/awardSeasons'
import { supabase } from '../../../lib/supabaseClient'
import { useToast } from '../../../lib/ToastContext'
import { saveSpotlight } from '../../../data/spotlights'
import { awardWinners, spotlightFromWinner } from '../../../../api/_lib/storyRules.js'

async function winnersOf(seasonId) {
  const categories = await supabase.from('award_categories').select('id, title').eq('season_id', seasonId)
  if (categories.error) throw categories.error
  const ids = categories.data.map((category) => category.id)
  const [nominees, tally] = await Promise.all([
    supabase.from('award_nominees').select('id, name, photo_url').in('category_id', ids),
    supabase.rpc('award_tally', { p_season_id: seasonId }),
  ])
  if (nominees.error) throw nominees.error
  if (tally.error) throw tally.error
  return awardWinners(categories.data, nominees.data, tally.data)
}

/** Turns a revealed award season into draft spotlights. Drafts only: nothing is public until somebody writes it up. */
export default function SpotlightFromAwards({ existing, onDone }) {
  const seasons = (useAllSeasonsQuery().data ?? []).filter((season) => season.phase === 'revealed')
  const [seasonId, setSeasonId] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  if (seasons.length === 0) return null

  async function create() {
    const season = seasons.find((entry) => entry.id === seasonId)
    setBusy(true)
    try {
      const taken = existing.map((row) => row.slug)
      // Running the same season twice must not duplicate anybody.
      const seen = new Set(existing.map((row) => `${row.name}|${row.headline}`))
      let made = 0
      for (const winner of await winnersOf(season.id)) {
        const row = spotlightFromWinner({ ...winner, season: season.title })
        if (seen.has(`${row.name}|${row.headline}`)) continue
        const saved = await saveSpotlight({ ...row, status: 'draft' }, { taken })
        taken.push(saved.slug)
        made += 1
      }
      toast.success(made ? `${made} draft${made === 1 ? '' : 's'} created.` : 'Every winner already has a spotlight.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
      onDone()
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={seasonId} onChange={(event) => setSeasonId(event.target.value)} aria-label="Award season" className="min-h-10 rounded-md border border-hairline bg-surface px-3 text-sm text-ink">
        <option value="">Draft from award winners…</option>
        {seasons.map((season) => <option key={season.id} value={season.id}>{season.title}</option>)}
      </select>
      <Button variant="secondary" size="sm" disabled={!seasonId} loading={busy} onClick={create}>Create drafts</Button>
    </div>
  )
}
