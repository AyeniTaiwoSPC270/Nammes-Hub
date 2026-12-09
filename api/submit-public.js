import { createHash } from 'node:crypto'
import { getSupabaseAdmin } from './_lib/supabaseAdmin.js'
import { verifyTurnstile } from './_lib/turnstileVerify.js'
import { validateContact, validateReport, validateFeedback, validateAnswers } from './_lib/publicSubmission.js'
import { validateSubscription, validateVote, validateEntrant, validatePredictions } from './_lib/hodFan.js'
import { isUuid } from './_lib/validate.js'
import { withValidatedBody } from './_lib/validated.js'
import { SubmitPublicSchema } from './_lib/schemas/submit-public.js'
import { limitRequest } from './_lib/rate-limit.js'

// The raw token never reaches the database; only this hash does. 100 characters is generous for a
// UUID and still bounded, so a payload cannot store an essay in the identity column.
function deviceHashFrom(body) {
  const device = typeof body?.device === 'string' ? body.device.trim() : ''
  if (device.length < 8 || device.length > 100) return null
  return createHash('sha256').update(device).digest('hex')
}

// Public submissions (contact form, and responses to public forms from people who are not signed in).
// The Turnstile check happens here, on the server, so a bot cannot skip it by talking to the database directly.
export function createSubmitPublicHandler({
  getClient = getSupabaseAdmin,
  verify = verifyTurnstile,
  env = process.env,
} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const body = req.body ?? {}
    const SUPPORTED = [
      'contact',
      'form_response',
      'report',
      'feedback',
      'hod_vote',
      'hod_prediction',
      'hod_subscribe',
    ]
    if (!SUPPORTED.includes(body.type)) {
      res.status(400).json({ error: 'Unsupported submission type' })
      return
    }

    // Every public submission is counted before the Turnstile call, so a script that never solves the challenge still
    // costs one Redis command rather than a verification round trip. A ballot keys on its device hash instead of the
    // address, because a lecture hall shares one address and every student behind it must still vote once.
    //
    // Votes fail closed: during a limiter outage the choice is to accept unlimited ballots or refuse them, and a
    // refused vote is a complaint while a hundred stuffed ones are an election nobody trusts.
    const bucket =
      body.type === 'hod_vote'
        ? { bucket: 'vote', limit: 20, failClosed: true }
        : body.type === 'form_response'
          ? { bucket: 'form', limit: 30 }
          : body.type === 'hod_prediction'
            ? { bucket: 'prediction', limit: 30 }
            : { bucket: 'contact', limit: 30 }
    const deviceHash = body.type === 'hod_vote' ? deviceHashFrom(body) : null
    if (!(await limitRequest(req, res, { ...bucket, identity: deviceHash ? `device:${deviceHash}` : null }))) return

    // Rollout safety: with no site key configured the check is not in use and is skipped.
    // If the site key is set but the secret is missing, refuse rather than quietly skip a check that is meant to run.
    if (env.VITE_TURNSTILE_SITE_KEY) {
      if (!env.TURNSTILE_SECRET) {
        console.error('submit-public: TURNSTILE_SECRET is not set while the site key is')
        res.status(503).json({ error: 'Submissions are temporarily unavailable' })
        return
      }
      if (!body.token) {
        res.status(400).json({ error: 'Please complete the verification check' })
        return
      }
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
      const verified = await verify({ token: body.token, secret: env.TURNSTILE_SECRET, ip })
      if (!verified) {
        res.status(403).json({ error: 'Verification failed. Reload the page and try again.' })
        return
      }
    }

    const supabaseAdmin = getClient()

    // Same pause switch the database rules honour for direct inserts. Reports have their own key:
    // pausing anonymous form responses must not also stop a visitor reporting a broken link.
    const flagKey =
      body.type === 'report'
        ? 'reports'
        : body.type === 'feedback'
          ? 'feedback'
          : body.type === 'hod_vote' || body.type === 'hod_prediction' || body.type === 'hod_subscribe'
            ? 'hod_fan'
            : 'public_forms'
    const { data: flag } = await supabaseAdmin.from('feature_flags').select('enabled').eq('key', flagKey).maybeSingle()
    if (flag && flag.enabled === false) {
      res.status(503).json({ error: 'Submissions are temporarily paused' })
      return
    }

    if (body.type === 'contact') {
      const checked = validateContact(body)
      if (!checked.ok) {
        res.status(400).json({ error: checked.error })
        return
      }
      const { error } = await supabaseAdmin.from('contact_messages').insert(checked.value)
      if (error) {
        console.error('submit-public: contact insert failed', error)
        res.status(500).json({ error: 'Could not send your message. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    if (body.type === 'report') {
      const checked = validateReport(body)
      if (!checked.ok) {
        res.status(400).json({ error: checked.error })
        return
      }
      // `kind` is set here, never taken from the payload: a client that could choose it would be
      // able to file a message as a report, or a report as a message with no reply address.
      const { error } = await supabaseAdmin.from('contact_messages').insert({ kind: 'report', ...checked.value })
      if (error) {
        console.error('submit-public: report insert failed', error)
        res.status(500).json({ error: 'Could not send your report. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    if (body.type === 'feedback') {
      const checked = validateFeedback(body)
      if (!checked.ok) {
        res.status(400).json({ error: checked.error })
        return
      }
      // Identity is resolved here, never trusted: a payload claiming someone else's id would
      // attribute a rating to them. No token, or a token that does not verify, stores null -- the
      // rating itself is still worth having, so a stale session must not swallow it.
      let userId = null
      if (typeof body.accessToken === 'string' && body.accessToken) {
        const { data, error } = await supabaseAdmin.auth.getUser(body.accessToken)
        if (!error) userId = data?.user?.id ?? null
      }
      const { error } = await supabaseAdmin.from('hub_feedback').insert({ ...checked.value, user_id: userId })
      if (error) {
        console.error('submit-public: feedback insert failed', error)
        res.status(500).json({ error: 'Could not save your rating. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    if (body.type === 'hod_vote') {
      if (!isUuid(body.matchId)) {
        res.status(400).json({ error: 'Invalid match' })
        return
      }
      const checked = validateVote(body)
      if (!checked.ok) {
        res.status(400).json({ error: checked.error })
        return
      }
      const deviceHash = deviceHashFrom(body)
      if (!deviceHash) {
        res.status(400).json({ error: 'Your device could not be read. Reload the page.' })
        return
      }

      // The match decides whether voting is open; a payload cannot claim it is final.
      const { data: match } = await supabaseAdmin
        .from('hod_matches')
        .select('id, status')
        .eq('id', body.matchId)
        .maybeSingle()
      if (!match) {
        res.status(404).json({ error: 'Match not found' })
        return
      }
      if (match.status !== 'final') {
        res.status(409).json({ error: 'Voting opens when the match is marked final.' })
        return
      }

      const { data: ballot } = await supabaseAdmin
        .from('hod_potm_ballots')
        .select('match_id, closes_at, revealed_at')
        .eq('match_id', body.matchId)
        .maybeSingle()
      if (!ballot) {
        res.status(409).json({ error: 'Voting has not opened for this match.' })
        return
      }
      if (ballot.revealed_at || (ballot.closes_at && new Date(ballot.closes_at) <= new Date())) {
        res.status(409).json({ error: 'Voting has closed for this match.' })
        return
      }

      if (checked.value.nomineeId) {
        const { data: nominee } = await supabaseAdmin
          .from('hod_potm_nominees')
          .select('id')
          .eq('id', checked.value.nomineeId)
          .eq('match_id', body.matchId)
          .maybeSingle()
        if (!nominee) {
          res.status(400).json({ error: 'That player is not on this ballot.' })
          return
        }
      }

      const { error } = await supabaseAdmin.from('hod_potm_votes').insert({
        match_id: body.matchId,
        nominee_id: checked.value.nomineeId,
        write_in_name: checked.value.writeIn,
        device_hash: deviceHash,
      })
      if (error) {
        // A unique violation is the one-vote rule doing its job, not a server fault.
        if (error.code === '23505') {
          res.status(409).json({ error: 'You have already voted on this match.' })
          return
        }
        console.error('submit-public: hod vote insert failed', error)
        res.status(500).json({ error: 'Could not save your vote. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    if (body.type === 'hod_subscribe') {
      const checked = validateSubscription(body)
      if (!checked.ok) {
        res.status(400).json({ error: checked.error })
        return
      }
      const { error } = await supabaseAdmin.from('hod_fan_subscriptions').upsert(
        { edition_id: body.editionId, ...checked.value },
        { onConflict: 'edition_id,email' },
      )
      if (error) {
        console.error('submit-public: hod subscription upsert failed', error)
        res.status(500).json({ error: 'Could not save your alert. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    if (body.type === 'hod_prediction') {
      if (!isUuid(body.editionId)) {
        res.status(400).json({ error: 'Invalid edition' })
        return
      }
      const entrant = validateEntrant(body)
      if (!entrant.ok) {
        res.status(400).json({ error: entrant.error })
        return
      }
      const deviceHash = deviceHashFrom(body)
      if (!deviceHash) {
        res.status(400).json({ error: 'Your device could not be read. Reload the page.' })
        return
      }

      // Which shape a pick takes is the sport's decision, so the rows have to be read before the card can
      // be validated. A chess pick has no scores to bound and a football pick has no winner to name.
      const requestedIds = [
        ...new Set(
          (Array.isArray(body.predictions) ? body.predictions : [])
            .map((pick) => pick?.matchId)
            .filter(isUuid),
        ),
      ]
      const { data: matches } = requestedIds.length
        ? await supabaseAdmin
            .from('hod_matches')
            .select('id, sport_id, status, starts_at, home_team_id, away_team_id, prediction_extras')
            .in('id', requestedIds)
        : { data: [] }

      const { data: sports } = await supabaseAdmin
        .from('hod_sports')
        .select('id, prediction_kind')
        .eq('edition_id', body.editionId)
      const kindBySport = new Map((sports ?? []).map((sport) => [sport.id, sport.prediction_kind]))
      const kindByMatch = new Map(
        (matches ?? []).map((match) => [match.id, kindBySport.get(match.sport_id)]),
      )

      // Which players a first-scorer pick may name is read from the two squads actually playing, never from
      // the payload: a player id from another fixture would otherwise be storable and ungradeable.
      const teamIds = [
        ...new Set(
          (matches ?? [])
            .filter((match) => match.prediction_extras)
            .flatMap((match) => [match.home_team_id, match.away_team_id])
            .filter(Boolean),
        ),
      ]
      const { data: squadRows } = teamIds.length
        ? await supabaseAdmin.from('hod_players').select('id, team_id').in('team_id', teamIds)
        : { data: [] }
      const playersByTeam = new Map()
      for (const row of squadRows ?? []) {
        const list = playersByTeam.get(row.team_id) ?? []
        list.push(row.id)
        playersByTeam.set(row.team_id, list)
      }
      const extrasByMatch = new Map()
      for (const match of matches ?? []) {
        if (!match.prediction_extras) continue
        const ids = new Set([
          ...(playersByTeam.get(match.home_team_id) ?? []),
          ...(playersByTeam.get(match.away_team_id) ?? []),
        ])
        extrasByMatch.set(match.id, ids)
      }

      const picks = validatePredictions(body.predictions, kindByMatch, extrasByMatch)
      if (!picks.ok) {
        res.status(400).json({ error: picks.error })
        return
      }

      const ids = picks.value.map((pick) => pick.matchId)
      const byId = new Map((matches ?? []).map((match) => [match.id, match]))
      if (byId.size !== ids.length) {
        res.status(400).json({ error: 'A fixture could not be found.' })
        return
      }

      const sportIds = new Set((sports ?? []).map((sport) => sport.id))
      if (sportIds.size === 0) {
        res.status(400).json({ error: 'That edition has no sports.' })
        return
      }

      const now = Date.now()
      for (const pick of picks.value) {
        const match = byId.get(pick.matchId)
        if (!sportIds.has(match.sport_id)) {
          res.status(400).json({ error: 'That fixture is not part of this edition.' })
          return
        }
        if (match.status !== 'scheduled' || (match.starts_at && new Date(match.starts_at).getTime() <= now)) {
          res.status(409).json({ error: 'That match has started, so its prediction is locked.' })
          return
        }
      }

      let { data: entrantRow } = await supabaseAdmin
        .from('hod_prediction_entrants')
        .select('id')
        .eq('edition_id', body.editionId)
        .eq('device_hash', deviceHash)
        .maybeSingle()

      if (!entrantRow) {
        const { data, error } = await supabaseAdmin
          .from('hod_prediction_entrants')
          .insert({
            edition_id: body.editionId,
            device_hash: deviceHash,
            nickname: entrant.value.nickname,
            level: entrant.value.level,
          })
          .select('id')
          .single()
        if (error) {
          if (error.code === '23505') {
            // Two taps from one device in flight: adopt the row the other one created.
            const { data: existing } = await supabaseAdmin
              .from('hod_prediction_entrants')
              .select('id')
              .eq('edition_id', body.editionId)
              .eq('device_hash', deviceHash)
              .maybeSingle()
            entrantRow = existing
          } else {
            console.error('submit-public: hod entrant insert failed', error)
            res.status(500).json({ error: 'Could not start your entry. Please try again.' })
            return
          }
        } else {
          entrantRow = data
        }
      }

      if (!entrantRow) {
        res.status(500).json({ error: 'Could not start your entry. Please try again.' })
        return
      }

      const rows = picks.value.map((pick) => ({
        entrant_id: entrantRow.id,
        match_id: pick.matchId,
        home_score: pick.homeScore ?? null,
        away_score: pick.awayScore ?? null,
        pick: pick.pick ?? null,
        first_scorer_id: pick.firstScorerId ?? null,
        red_card_pick: pick.redCardPick ?? null,
      }))
      const { error } = await supabaseAdmin
        .from('hod_predictions')
        .upsert(rows, { onConflict: 'entrant_id,match_id' })
      if (error) {
        console.error('submit-public: hod predictions upsert failed', error)
        res.status(500).json({ error: 'Could not save your predictions. Please try again.' })
        return
      }
      res.status(200).json({ ok: true })
      return
    }

    // form_response
    if (!isUuid(body.formId)) {
      res.status(400).json({ error: 'Invalid form' })
      return
    }
    const { data: form } = await supabaseAdmin
      .from('forms')
      .select('id, is_accepting_responses, closes_at, require_signin')
      .eq('id', body.formId)
      .maybeSingle()
    if (!form) {
      res.status(404).json({ error: 'Form not found' })
      return
    }
    const closed = !form.is_accepting_responses || (form.closes_at && new Date(form.closes_at) <= new Date())
    if (closed || form.require_signin) {
      res.status(403).json({ error: 'This form is not accepting anonymous responses' })
      return
    }
    const { data: questions } = await supabaseAdmin.from('form_questions').select('id').eq('form_id', form.id)
    if (!validateAnswers(body.answers, (questions ?? []).map((q) => q.id))) {
      res.status(400).json({ error: 'Your answers could not be read. Reload the form and try again.' })
      return
    }
    const { error } = await supabaseAdmin.from('form_responses').insert({
      form_id: form.id,
      respondent_id: null,
      respondent_email: null,
      answers: body.answers,
    })
    if (error) {
      console.error('submit-public: response insert failed', error)
      res.status(500).json({ error: 'Could not save your response. Please try again.' })
      return
    }
    res.status(200).json({ ok: true })
  }
}

export default withValidatedBody(SubmitPublicSchema, createSubmitPublicHandler())
