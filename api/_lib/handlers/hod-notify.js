import { inlineCss } from '../inlineCss.js'
import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { logError } from '../logError.js'
import { enqueueEmails } from '../emailQueue.js'
import { loadEmailDesign } from '../emailTemplates.js'
import { hodFanContent, renderEmail, systemDesign, SITE_URL } from '../emailDesign.js'
import { isWebhookAuthentic } from '../webhookAuth.js'

const ROUTE = 'hod-notify'

// The signed identity this route answers to. The pair must not be one any other call signs: the HMAC covers
// only (timestamp, table, key), so a calendar or outbox signature replayed here would otherwise verify.
const SIGN_TABLE = 'hod_fan_subscriptions'
const SIGN_KEY = 'notify'

// A ballot's opening is news for a few hours; a settled match is news for a day. The window only narrows the
// query — the dedupe key is what makes a repeat tick harmless.
const OPEN_BALLOT_HOURS = 12
const SETTLED_HOURS = 24

function matchLabel(match, teamsById) {
  const label = (id) => {
    const team = teamsById.get(id)
    if (!team) return 'TBD'
    return team.name || `${team.level} Level`
  }
  return `${label(match.home_team_id)} v ${label(match.away_team_id)}`
}

export function createHodNotifyHandler({
  getClient = getSupabaseAdmin,
  enqueue = enqueueEmails,
  now = () => new Date(),
} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const supabaseAdmin = getClient()
    const authentic = await isWebhookAuthentic(supabaseAdmin, {
      headers: {
        'x-webhook-timestamp': req.headers['x-webhook-timestamp'],
        'x-webhook-signature': req.headers['x-webhook-signature'],
      },
      table: SIGN_TABLE,
      key: SIGN_KEY,
    })
    if (!authentic) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }

    const at = now()
    const openSince = new Date(at.getTime() - OPEN_BALLOT_HOURS * 3600_000).toISOString()
    const settledSince = new Date(at.getTime() - SETTLED_HOURS * 3600_000).toISOString()

    // The fan kill switch covers the mail as well: turning HOD fan engagement off without a deploy must stop
    // the email that points at a page a visitor can no longer use.
    const { data: flag, error: flagError } = await supabaseAdmin
      .from('feature_flags')
      .select('enabled')
      .eq('key', 'hod_fan')
      .maybeSingle()
    if (flagError) {
      console.error(`${ROUTE}: could not read the hod_fan flag`, flagError)
      await logError(supabaseAdmin, ROUTE, flagError, 500)
      res.status(500).json({ error: 'Could not read the fan flag' })
      return
    }
    if (flag && flag.enabled === false) {
      res.status(200).json({ queued: 0, skipped: 'hod-fan-off' })
      return
    }

    const { data: edition, error: editionError } = await supabaseAdmin
      .from('hod_editions')
      .select('id')
      .eq('is_current', true)
      .maybeSingle()
    if (editionError) {
      console.error(`${ROUTE}: could not read the current edition`, editionError)
      await logError(supabaseAdmin, ROUTE, editionError, 500)
      res.status(500).json({ error: 'Could not read the current edition' })
      return
    }
    if (!edition) {
      res.status(200).json({ queued: 0, skipped: 'no-edition' })
      return
    }

    const { data: subscribers, error: subscribersError } = await supabaseAdmin
      .from('hod_fan_subscriptions')
      .select('email, potm, predictions, token')
      .eq('edition_id', edition.id)
    if (subscribersError) {
      console.error(`${ROUTE}: could not read subscribers`, subscribersError)
      await logError(supabaseAdmin, ROUTE, subscribersError, 500)
      res.status(500).json({ error: 'Could not read subscribers' })
      return
    }
    const listeners = (subscribers ?? []).filter((row) => row.potm || row.predictions)
    if (listeners.length === 0) {
      res.status(200).json({ queued: 0, skipped: 'no-subscribers' })
      return
    }

    const { data: sports } = await supabaseAdmin.from('hod_sports').select('id').eq('edition_id', edition.id)
    const sportIds = (sports ?? []).map((sport) => sport.id)
    if (sportIds.length === 0) {
      res.status(200).json({ queued: 0, skipped: 'no-sports' })
      return
    }

    const { data: matches, error: matchesError } = await supabaseAdmin
      .from('hod_matches')
      .select('id, home_team_id, away_team_id, status, stage, slot')
      .in('sport_id', sportIds)
    if (matchesError) {
      console.error(`${ROUTE}: could not read matches`, matchesError)
      await logError(supabaseAdmin, ROUTE, matchesError, 500)
      res.status(500).json({ error: 'Could not read matches' })
      return
    }
    const matchesById = new Map((matches ?? []).map((match) => [match.id, match]))

    const teamIds = [
      ...new Set(
        (matches ?? []).flatMap((match) => [match.home_team_id, match.away_team_id]).filter(Boolean),
      ),
    ]
    const { data: teams } = teamIds.length
      ? await supabaseAdmin.from('hod_teams').select('id, name, level').in('id', teamIds)
      : { data: [] }
    const teamsById = new Map((teams ?? []).map((team) => [team.id, team]))

    // Ballots that appeared recently and are still worth voting in.
    const { data: ballots, error: ballotsError } = await supabaseAdmin
      .from('hod_potm_ballots')
      .select('match_id, closes_at, revealed_at, created_at')
      .in('match_id', [...matchesById.keys()])
      .is('revealed_at', null)
      .gte('created_at', openSince)
    if (ballotsError) {
      console.error(`${ROUTE}: could not read ballots`, ballotsError)
      await logError(supabaseAdmin, ROUTE, ballotsError, 500)
      res.status(500).json({ error: 'Could not read ballots' })
      return
    }

    const savedDesign = await loadEmailDesign(supabaseAdmin, 'hod_fan')
    const design = savedDesign ?? systemDesign('hod_fan')

    const queue = []
    const push = (matchId, kind, label, votesFor) => {
      const content = hodFanContent({
        kind,
        matchLabel: label,
        voteUrl: `${SITE_URL}/hod-games/vote/${matchId}`,
      })
      const html = inlineCss(renderEmail({ design, content, now: at }))
      for (const listener of listeners) {
        if (!listener[votesFor === 'potm' ? 'potm' : 'predictions']) continue
        queue.push({
          kind: 'hod-fan',
          to: listener.email,
          subject: content.subject,
          html,
          // The address is part of the key on purpose: `email_outbox.dedupe_key` is unique, so a key without
          // it would collapse the whole fan-out to one row and mail one person.
          dedupeKey: `hod-${kind}:${matchId}:${listener.email}`,
          replyTo: null,
        })
      }
    }

    for (const ballot of ballots ?? []) {
      const match = matchesById.get(ballot.match_id)
      if (!match) continue
      push(ballot.match_id, 'potm-open', matchLabel(match, teamsById), 'potm')
    }

    // A settled match is read from `updated_at`: the desk's compare-and-swap writes it on every save, and a
    // result that has sat final for a day has already been announced.
    const { data: settled, error: settledError } = await supabaseAdmin
      .from('hod_matches')
      .select('id, updated_at')
      .in('sport_id', sportIds)
      .eq('status', 'final')
      .gte('updated_at', settledSince)
    if (settledError) {
      console.error(`${ROUTE}: could not read settled matches`, settledError)
      await logError(supabaseAdmin, ROUTE, settledError, 500)
      res.status(500).json({ error: 'Could not read settled matches' })
      return
    }
    for (const row of settled ?? []) {
      const match = matchesById.get(row.id)
      if (!match) continue
      push(row.id, 'settled', matchLabel(match, teamsById), 'predictions')
    }

    if (queue.length === 0) {
      res.status(200).json({ queued: 0 })
      return
    }

    const { queued, error: queueError } = await enqueue(supabaseAdmin, queue)
    if (queueError) {
      // A partial insert self-heals: the next tick offers the identical keys and the upsert adds only the
      // missing rows.
      console.error(`${ROUTE}: could not queue fan emails`, queueError)
      await logError(supabaseAdmin, ROUTE, queueError, 500)
      res.status(500).json({ error: 'Could not queue the fan emails' })
      return
    }

    res.status(200).json({ queued })
  }
}

export default createHodNotifyHandler()
