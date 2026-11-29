// The fan side of HOD Games: the anonymous Player of the Match vote, the prediction league, and the
// photos link on a fixture.
//
// Identity is a random token in localStorage, sent to the server as a SHA-256 hash. There is no
// account, so there is nothing to sign in to and nothing to clear up after the tournament; a phone
// that clears its browser is simply a new voter. Writes go through `/api/submit-public` (Turnstile +
// service role), never straight to these tables, which is why the browser only ever reads aggregates.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient'
import { submitPublic } from './publicSubmit'
import { normaliseWriteIn } from '../../api/_lib/hodFan.js'

export const HOD_FAN_QUERY_KEY = ['hodFan']
const DEVICE_KEY = 'nammes-hod-device'

/** The device token, created once and kept. `null` when storage is blocked (private mode, disabled cookies). */
export function getDeviceToken() {
  try {
    const existing = window.localStorage.getItem(DEVICE_KEY)
    if (existing) return existing
    const token =
      globalThis.crypto?.randomUUID?.() ?? `hod-${Date.now()}-${Math.random().toString(36).slice(2)}`
    window.localStorage.setItem(DEVICE_KEY, token)
    return token
  } catch {
    return null
  }
}

/** SHA-256 of the token, lowercase hex. The digest needs a secure context; the caller shows a plain refusal. */
export async function hashDevice(token = getDeviceToken()) {
  if (!token || !globalThis.crypto?.subtle) return null
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function useHodFanFlag() {
  const { data } = useQuery({
    queryKey: ['feature_flags', 'hod_fan'],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('feature_flags')
        .select('enabled')
        .eq('key', 'hod_fan')
        .maybeSingle()
      // The flag is seeded off, so a missing row means off. An error fails closed: voting and
      // predictions are the only thing this hides, and showing a form that cannot save is worse.
      if (error) return false
      return row?.enabled ?? false
    },
  })
  return data ?? false
}

// ---------- Player of the Match ----------

async function fetchVotePage(matchId) {
  const { data: match, error: matchError } = await supabase
    .from('hod_matches')
    .select('*')
    .eq('id', matchId)
    .maybeSingle()
  if (matchError) throw matchError
  if (!match) return null

  const [sportResult, teamsResult, ballotResult, nomineesResult] = await Promise.all([
    supabase.from('hod_sports').select('*').eq('id', match.sport_id).maybeSingle(),
    supabase.from('hod_teams').select('*').in('id', [match.home_team_id, match.away_team_id].filter(Boolean)),
    supabase.from('hod_potm_ballots').select('*').eq('match_id', matchId).maybeSingle(),
    supabase.from('hod_potm_nominees').select('*').eq('match_id', matchId).order('sort').order('display_name'),
  ])
  for (const result of [sportResult, teamsResult, ballotResult, nomineesResult]) {
    if (result.error) throw result.error
  }

  const nominees = nomineesResult.data ?? []
  const playerIds = nominees.map((nominee) => nominee.player_id).filter(Boolean)
  const playersResult = playerIds.length
    ? await supabase.from('hod_players').select('*').in('id', playerIds)
    : { data: [] }
  if (playersResult.error) throw playersResult.error
  const playersById = new Map((playersResult.data ?? []).map((player) => [player.id, player]))
  const teams = teamsResult.data ?? []

  const ballot = ballotResult.data
  let tally = []
  // `hod_potm_tally` itself refuses to count before the reveal; asking early only spends a round trip.
  if (ballot?.revealed_at || ballot?.live_tally) {
    const { data, error } = await supabase.rpc('hod_potm_tally', { p_match: matchId })
    if (error) throw error
    tally = data ?? []
  }

  return {
    match,
    sport: sportResult.data,
    home: teams.find((team) => team.id === match.home_team_id) ?? null,
    away: teams.find((team) => team.id === match.away_team_id) ?? null,
    ballot,
    nominees: nominees.map((nominee) => {
      const player = nominee.player_id ? playersById.get(nominee.player_id) : null
      return {
        ...nominee,
        player: player ?? null,
        team: player ? teams.find((team) => team.id === player.team_id) ?? null : null,
      }
    }),
    tally,
  }
}

export function useVotePageQuery(matchId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'vote', matchId ?? 'none'],
    queryFn: () => fetchVotePage(matchId),
    enabled: Boolean(matchId),
  })
}

/** The Desk's nomination panel: the ballot and its shortlist for one match. */
export function useMatchBallotQuery(matchId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'ballot', matchId ?? 'none'],
    queryFn: async () => {
      const [ballotResult, nomineesResult] = await Promise.all([
        supabase.from('hod_potm_ballots').select('*').eq('match_id', matchId).maybeSingle(),
        supabase.from('hod_potm_nominees').select('*').eq('match_id', matchId).order('sort'),
      ])
      if (ballotResult.error) throw ballotResult.error
      if (nomineesResult.error) throw nomineesResult.error
      return { ballot: ballotResult.data, nominees: nomineesResult.data ?? [] }
    },
    enabled: Boolean(matchId),
  })
}

/**
 * Every ballot in the edition, so a fixture row can say "Vote" without one query per match. A ballot's own
 * `revealed_at`/`closes_at` decide whether the link is live; the row does not need its nominees to link out.
 */
export function useBallotIndexQuery(matchIds) {
  const ids = [...new Set(matchIds ?? [])].sort()
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'ballots', ids.join(',') || 'none'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_potm_ballots')
        .select('match_id, closes_at, revealed_at')
        .in('match_id', ids)
      if (error) throw error
      return data ?? []
    },
    enabled: ids.length > 0,
  })
}

/** The winning name per revealed match, for the fixture rows. */
export function usePotmWinnersQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'winners', editionId ?? 'none'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('hod_potm_winners', { p_edition: editionId })
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(editionId),
  })
}

export async function submitHodVote({ matchId, nomineeId, writeIn, token }) {
  const device = await hashDevice()
  if (!device) throw new Error('This browser cannot store a vote. Try a normal browser window.')
  await submitPublic({
    type: 'hod_vote',
    matchId,
    nomineeId: nomineeId ?? null,
    writeIn: writeIn ?? null,
    device,
    token: token ?? '',
  })
}

// ---------- Prediction league ----------

async function fetchPredictPage(editionId) {
  const { data: sports, error: sportsError } = await supabase
    .from('hod_sports')
    .select('*')
    .eq('edition_id', editionId)
    .order('sort')
  if (sportsError) throw sportsError

  const sportIds = (sports ?? []).map((sport) => sport.id)
  if (sportIds.length === 0) {
    return { editionId, sports: [], teams: [], matches: [], mine: [], nickname: '', level: 100 }
  }

  const [teamsResult, matchesResult] = await Promise.all([
    // Players come back nested: a first-scorer pick names one, so the card needs both squads without a
    // second round of queries per fixture.
    supabase.from('hod_teams').select('*, hod_players(id, full_name)').in('sport_id', sportIds),
    supabase.from('hod_matches').select('*').in('sport_id', sportIds).order('starts_at', { ascending: true }),
  ])
  if (teamsResult.error) throw teamsResult.error
  if (matchesResult.error) throw matchesResult.error

  const device = await hashDevice()
  let mine = []
  if (device) {
    const { data, error } = await supabase.rpc('hod_my_predictions', {
      p_edition: editionId,
      p_device_hash: device,
    })
    if (error) throw error
    mine = data ?? []
  }

  return {
    editionId,
    sports: sports ?? [],
    teams: (teamsResult.data ?? []).map(({ hod_players: players, ...team }) => ({
      ...team,
      players: [...(players ?? [])].sort((a, b) => a.full_name.localeCompare(b.full_name)),
    })),
    matches: matchesResult.data ?? [],
    mine,
    nickname: mine[0]?.nickname ?? '',
    level: mine[0]?.level ?? 100,
  }
}

export function usePredictPageQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'predict', editionId ?? 'none'],
    queryFn: () => fetchPredictPage(editionId),
    enabled: Boolean(editionId),
    // A finished match has to reach the card the visitor is looking at, otherwise “predictions closed” still
    // reads as closed long after the result is up. Poll only while something is actually being played.
    refetchInterval: (query) =>
      (query.state.data?.matches ?? []).some((match) => match.status === 'live') ? 20000 : false,
  })
}

export async function submitPredictions({ editionId, nickname, level, picks, token }) {
  const device = await hashDevice()
  if (!device) throw new Error('This browser cannot store an entry. Try a normal browser window.')
  await submitPublic({
    type: 'hod_prediction',
    editionId,
    device,
    nickname,
    level,
    predictions: picks,
    token: token ?? '',
  })
}

export async function subscribeToHodAlerts({ editionId, email, potm, predictions, token }) {
  await submitPublic({
    type: 'hod_subscribe',
    editionId,
    email,
    potm,
    predictions,
    token: token ?? '',
  })
}

/** The unsubscribe link's token is the whole credential; the function matches on it and turns both flags off. */
export async function unsubscribeFromHodAlerts(token) {
  const { data, error } = await supabase.rpc('hod_unsubscribe', { p_token: token })
  if (error) throw error
  return data === true
}

export function useLeaderboardQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'leaderboard', editionId ?? 'none'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('hod_leaderboard', { p_edition: editionId })
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(editionId),
  })
}

/** The reader's position, so the page can append their row when they are outside the top 50. */
export async function fetchMyPosition(editionId) {
  const device = await hashDevice()
  if (!device) return null
  const { data, error } = await supabase.rpc('hod_my_leaderboard', {
    p_edition: editionId,
    p_device_hash: device,
  })
  if (error) throw error
  return data?.[0] ?? null
}

// ---------- Admin: Fans tab ----------

function ensure(rows, noun) {
  if (!rows || rows.length === 0) {
    throw new Error(`No changes were saved — your account may not have admin access to change ${noun}.`)
  }
  return rows
}

async function fetchFansAdmin(editionId) {
  const { data: sports, error: sportsError } = await supabase
    .from('hod_sports')
    .select('id, name, slug')
    .eq('edition_id', editionId)
    .order('sort')
  if (sportsError) throw sportsError

  const sportIds = (sports ?? []).map((sport) => sport.id)
  const [teamsResult, matchesResult, entrantsResult] = await Promise.all([
    supabase.from('hod_teams').select('*').in('sport_id', sportIds.length ? sportIds : ['00000000-0000-0000-0000-000000000000']),
    supabase
      .from('hod_matches')
      .select('*')
      .in('sport_id', sportIds.length ? sportIds : ['00000000-0000-0000-0000-000000000000'])
      .order('starts_at', { ascending: true }),
    supabase.from('hod_prediction_entrants').select('*').eq('edition_id', editionId).order('created_at'),
  ])
  for (const result of [teamsResult, matchesResult, entrantsResult]) {
    if (result.error) throw result.error
  }

  const matches = matchesResult.data ?? []
  const matchIds = matches.map((match) => match.id)
  const [ballotsResult, nomineesResult, votesResult] = await Promise.all([
    supabase.from('hod_potm_ballots').select('*').in('match_id', matchIds.length ? matchIds : ['00000000-0000-0000-0000-000000000000']),
    supabase.from('hod_potm_nominees').select('*').in('match_id', matchIds.length ? matchIds : ['00000000-0000-0000-0000-000000000000']),
    supabase.from('hod_potm_votes').select('*').in('match_id', matchIds.length ? matchIds : ['00000000-0000-0000-0000-000000000000']),
  ])
  for (const result of [ballotsResult, nomineesResult, votesResult]) {
    if (result.error) throw result.error
  }

  return {
    sports: sports ?? [],
    teams: teamsResult.data ?? [],
    matches,
    ballots: ballotsResult.data ?? [],
    nominees: nomineesResult.data ?? [],
    votes: votesResult.data ?? [],
    entrants: entrantsResult.data ?? [],
  }
}

export function useFansAdminQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_FAN_QUERY_KEY, 'admin', editionId ?? 'none'],
    queryFn: () => fetchFansAdmin(editionId),
    enabled: Boolean(editionId),
  })
}

export function useFanMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: HOD_FAN_QUERY_KEY }),
  })
}

export async function saveBallot({ matchId, closesAt }) {
  const rows = await supabase
    .from('hod_potm_ballots')
    .upsert({ match_id: matchId, closes_at: closesAt }, { onConflict: 'match_id' })
    .select()
  if (rows.error) throw rows.error
  return ensure(rows.data, 'this ballot')[0]
}

export async function setBallotDeadline(matchId, closesAt) {
  const { data, error } = await supabase
    .from('hod_potm_ballots')
    .update({ closes_at: closesAt })
    .eq('match_id', matchId)
    .select()
  if (error) throw error
  return ensure(data, 'this ballot')[0]
}

export async function setBallotLiveTally(matchId, live) {
  const { data, error } = await supabase
    .from('hod_potm_ballots')
    .update({ live_tally: Boolean(live) })
    .eq('match_id', matchId)
    .select()
  if (error) throw error
  return ensure(data, 'this ballot')[0]
}

export async function revealBallot(matchId, revealed) {
  const { data, error } = await supabase
    .from('hod_potm_ballots')
    .update({ revealed_at: revealed ? new Date().toISOString() : null })
    .eq('match_id', matchId)
    .select()
  if (error) throw error
  return ensure(data, 'this ballot')[0]
}

export async function saveNominee({ id, matchId, displayName, playerId, sort }) {
  const name = String(displayName || '').trim()
  if (name.length < 1 || name.length > 60) throw new Error('A nominee needs a name of 1 to 60 characters.')
  const { data, error } = await supabase
    .from('hod_potm_nominees')
    .upsert(
      { id, match_id: matchId, display_name: name, player_id: playerId || null, sort: Number(sort) || 0 },
      { onConflict: 'id' },
    )
    .select()
  if (error) throw error
  return ensure(data, 'this nominee')[0]
}

export async function deleteNominee(id) {
  const { data, error } = await supabase.from('hod_potm_nominees').delete().eq('id', id).select()
  if (error) throw error
  return ensure(data, 'this nominee')
}

/** Promote every write-in that folds to the same key, so "ada" and "Ada." become one nominee. */
export async function promoteWriteIn(matchId, name) {
  const { data, error } = await supabase.rpc('hod_potm_promote', { p_match: matchId, p_name: name })
  if (error) throw error
  if (!data) throw new Error('No changes were saved — your account may not have admin access to promote a write-in.')
  return data
}

export async function deleteWriteInGroup(matchId, name, votes) {
  const key = normaliseWriteIn(name)
  const ids = votes
    .filter((vote) => vote.match_id === matchId && vote.write_in_name && normaliseWriteIn(vote.write_in_name) === key)
    .map((vote) => vote.id)
  if (ids.length === 0) return
  const { data, error } = await supabase.from('hod_potm_votes').delete().in('id', ids).select()
  if (error) throw error
  return ensure(data, 'these votes')
}

export async function savePhotoUrl(matchId, photoUrl) {
  const url = String(photoUrl || '').trim()
  if (url && !/^https:\/\//.test(url)) throw new Error('The photo link must start with https://')
  if (url.length > 500) throw new Error('Keep the photo link under 500 characters.')
  const { data, error } = await supabase
    .from('hod_matches')
    .update({ photo_url: url || null })
    .eq('id', matchId)
    .select()
  if (error) throw error
  return ensure(data, 'this fixture')[0]
}

export async function setEntrantHidden(id, hidden) {
  const { data, error } = await supabase
    .from('hod_prediction_entrants')
    .update({ hidden: Boolean(hidden) })
    .eq('id', id)
    .select()
  if (error) throw error
  return ensure(data, 'this entrant')[0]
}

export async function renameEntrant(id, nickname) {
  const name = String(nickname || '').trim()
  if (name.length < 2 || name.length > 20) throw new Error('A nickname needs 2 to 20 characters.')
  const { data, error } = await supabase
    .from('hod_prediction_entrants')
    .update({ nickname: name })
    .eq('id', id)
    .select()
  if (error) throw error
  return ensure(data, 'this entrant')[0]
}
