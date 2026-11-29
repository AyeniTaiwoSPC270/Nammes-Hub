// Supabase wiring for HOD Games: one edition bundle for the public page, and the writes the admin's
// six tabs use.
//
// Every table is public-read, so this is the anon client, not an admin one. Writes are gated by
// `is_admin()` at the database (supabase/migrations/20261129120000_hod_games.sql).
//
// A result deliberately bypasses the review queue: a score queued for owner approval is a score missing
// from the page during a live match. The setup a competition is built from — a sport, a squad, a player —
// is content, so a caller may pass `review: 'insert' | 'update'` and the write becomes a change request
// instead (20261129270000_hod_review_queue.sql).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { submitChangeRequest } from './changeRequests'
import { supabase } from '../lib/supabaseClient'
import { sanitizeSportFormat, generateFixtures, deriveBracket } from '../../api/_lib/hodFormat.js'
import { sanitizeClock } from '../../api/_lib/hodClock.js'
import { sanitizePlacementPoints } from '../../api/_lib/hodStandings.js'
import { cleanPredictionKind } from '../../api/_lib/hodFan.js'
import { cleanPreset, cleanRepresentatives, defaultRepresentatives, matchRules } from '../../api/_lib/hodPresets.js'
import { cleanSeats } from '../../api/_lib/hodBoardGames.js'

export const HOD_QUERY_KEY = ['hod']

/** The slug rule the table's check constraint enforces, applied before the write so the error is readable. */
export function hodSlug(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

async function unwrap(promise, noun) {
  const { data, error } = await promise
  if (error) throw error
  if (!data || (Array.isArray(data) && data.length === 0)) {
    throw new Error(`No changes were saved — your account may not have admin access to change ${noun}.`)
  }
  return data
}

// ---------- reads ----------

async function fetchCurrentEdition() {
  const { data, error } = await supabase
    .from('hod_editions')
    .select('*')
    .eq('is_current', true)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function fetchHodBundle(editionId) {
  const { data: edition, error: editionError } = await supabase
    .from('hod_editions')
    .select('*')
    .eq('id', editionId)
    .maybeSingle()
  if (editionError) throw editionError
  if (!edition) return null

  const { data: sports, error: sportsError } = await supabase
    .from('hod_sports')
    .select('*')
    .eq('edition_id', editionId)
    .order('sort', { ascending: true })
    .order('name', { ascending: true })
  if (sportsError) throw sportsError

  const sportIds = (sports ?? []).map((sport) => sport.id)
  if (sportIds.length === 0) {
    return { edition, sports: [], teams: [], matches: [], placements: [], sponsors: [], boardGames: [] }
  }

  const [teamsResult, matchesResult, placementsResult, sponsorsResult, boardResult] = await Promise.all([
    // Players come back nested, one query rather than a second round for every team.
    supabase
      .from('hod_teams')
      .select('*, hod_players(*)')
      .in('sport_id', sportIds)
      .order('level', { ascending: true }),
    supabase
      .from('hod_matches')
      .select('*')
      .in('sport_id', sportIds)
      .order('slot', { ascending: true }),
    supabase.from('hod_placements').select('*').in('sport_id', sportIds),
    supabase.from('hod_sponsors').select('*').eq('edition_id', editionId).order('sort', { ascending: true }),
    // Four-level boards. Nested seats, one query, same shape the two-sided segments use.
    supabase
      .from('hod_board_games')
      .select('*, hod_board_seats(*)')
      .in('sport_id', sportIds)
      .order('played_at', { ascending: true }),
  ])

  for (const result of [teamsResult, matchesResult, placementsResult, sponsorsResult, boardResult]) {
    if (result.error) throw result.error
  }

  const teams = (teamsResult.data ?? []).map(({ hod_players: players, ...team }) => ({
    ...team,
    players: [...(players ?? [])].sort(
      (a, b) => Number(a.jersey_no ?? 999) - Number(b.jersey_no ?? 999) || a.full_name.localeCompare(b.full_name),
    ),
  }))

  return {
    edition,
    sports: sports ?? [],
    teams,
    matches: matchesResult.data ?? [],
    placements: placementsResult.data ?? [],
    sponsors: sponsorsResult.data ?? [],
    boardGames: (boardResult.data ?? []).map(({ hod_board_seats: seats, ...game }) => ({
      ...game,
      seats: (seats ?? []).sort((a, b) => Number(a.place ?? 99) - Number(b.place ?? 99)),
    })),
  }
}

export function hasLiveMatch(bundle) {
  return Boolean(bundle?.matches?.some((match) => match.status === 'live'))
}

/**
 * The current edition and everything under it, refreshed every 15 seconds while a match is live.
 *
 * Polling rather than a realtime subscription: one dependency fewer, and a dropped channel cannot leave
 * a stale score on the page. Refetch-on-focus is react-query's default and is what makes a phone that
 * was asleep at the venue catch up the moment it is opened.
 */
export function useHodEditionQuery() {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'current'],
    queryFn: async () => {
      const edition = await fetchCurrentEdition()
      if (!edition) return null
      return fetchHodBundle(edition.id)
    },
    refetchInterval: (query) => (hasLiveMatch(query.state.data) ? 15000 : false),
  })
}

/** Every edition, newest first — the admin's selector, including the ones that are not current. */
export function useHodEditionsQuery() {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'editions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_editions')
        .select('*')
        .order('starts_on', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return data ?? []
    },
  })
}

/** One edition and its contents, for the admin tabs. Disabled until an edition is chosen. */
export function useHodBundleQuery(editionId) {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'bundle', editionId ?? 'none'],
    queryFn: () => fetchHodBundle(editionId),
    enabled: Boolean(editionId),
  })
}

/**
 * The `hod_games` kill switch. Fails open for the same reason `useCalendarFlag` does: an unreachable
 * flag table must not hide a live tournament from every visitor, and the route redirecting itself
 * after paint is worse than a nav item blinking.
 */
export function useHodFlag() {
  const { data } = useQuery({
    queryKey: ['feature_flags', 'hod_games'],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from('feature_flags')
        .select('enabled')
        .eq('key', 'hod_games')
        .maybeSingle()
      if (error) return true
      return row?.enabled ?? true
    },
  })
  return data ?? true
}

// ---------- writes ----------

function cleanEdition(fields) {
  const edition = {
    id: fields.id,
    slug: hodSlug(fields.slug || fields.name),
    name: String(fields.name || '').trim(),
    tagline: fields.tagline ? String(fields.tagline).trim().slice(0, 160) : null,
    starts_on: fields.starts_on || null,
    ends_on: fields.ends_on || null,
    placement_points: sanitizePlacementPoints(fields.placement_points),
  }
  return edition
}

export async function saveEdition(fields) {
  const rows = await unwrap(
    supabase.from('hod_editions').upsert(cleanEdition(fields), { onConflict: 'id' }).select(),
    'this edition',
  )
  return rows[0]
}

export async function deleteEdition(id) {
  await unwrap(supabase.from('hod_editions').delete().eq('id', id).select(), 'this edition')
}

/**
 * Two writes, in this order. `hod_editions_one_current` is a partial unique index, so setting the new
 * row first would collide with the old one rather than replace it.
 */
export async function makeEditionCurrent(id) {
  const { error: clearError } = await supabase
    .from('hod_editions')
    .update({ is_current: false })
    .eq('is_current', true)
    .neq('id', id)
  if (clearError) throw clearError
  await unwrap(
    supabase.from('hod_editions').update({ is_current: true }).eq('id', id).select(),
    'the current edition',
  )
}

export async function saveSport(fields) {
  const clock = sanitizeClock({ periods: fields.clock_periods, minutes: fields.clock_minutes })
  // A non-owner admin queues the change instead of writing it. `review` is the action the request carries;
  // the row below is exactly the payload the apply function reads, so both paths write the same columns.
  const row = {
    id: fields.id,
    edition_id: fields.edition_id,
    name: String(fields.name || '').trim(),
    slug: hodSlug(fields.slug || fields.name),
    preset: cleanPreset(fields.preset),
    representatives: cleanRepresentatives(fields.representatives, defaultRepresentatives(fields.preset)),
    icon: fields.icon || 'trophy',
    sort: Number(fields.sort) || 0,
    format: sanitizeSportFormat(fields.format),
    clock_periods: clock.periods,
    clock_minutes: clock.minutes,
    prediction_kind: cleanPredictionKind(fields.prediction_kind),
    board_games: Boolean(fields.board_games),
  }
  if (fields.review === 'insert' || fields.review === 'update') {
    await submitChangeRequest('hod_sport', fields.review, fields.id ?? null, row)
    return { pending: true }
  }
  const rows = await unwrap(
    supabase.from('hod_sports').upsert(row, { onConflict: 'id' }).select(),
    'this sport',
  )
  return rows[0]
}

export async function deleteSport(id) {
  await unwrap(supabase.from('hod_sports').delete().eq('id', id).select(), 'this sport')
}

export async function saveTeam(fields) {
  const row = {
    id: fields.id,
    sport_id: fields.sport_id,
    level: Number(fields.level),
    name: fields.name ? String(fields.name).trim().slice(0, 60) : null,
    entry: fields.entry === 'knockout' ? 'knockout' : 'group',
    // The signup bridge: a form and the three questions that carry a player's details. A question mapped
    // without a form would never fire, so the questions are cleared with it.
    signup_form_id: fields.signup_form_id || null,
    signup_name_question: fields.signup_form_id ? fields.signup_name_question || null : null,
    signup_role_question: fields.signup_form_id ? fields.signup_role_question || null : null,
    signup_jersey_question: fields.signup_form_id ? fields.signup_jersey_question || null : null,
  }
  if (fields.review === 'insert' || fields.review === 'update') {
    await submitChangeRequest('hod_team', fields.review, fields.id ?? null, row)
    return { pending: true }
  }
  const rows = await unwrap(
    supabase.from('hod_teams').upsert(row, { onConflict: 'id' }).select(),
    'this team',
  )
  return rows[0]
}

export async function savePlayer(fields) {
  const row = {
    id: fields.id,
    team_id: fields.team_id,
    full_name: String(fields.full_name || '').trim().slice(0, 80),
    jersey_no: fields.jersey_no === '' || fields.jersey_no == null ? null : Number(fields.jersey_no),
    role: fields.role ? String(fields.role).trim().slice(0, 40) : null,
    is_captain: Boolean(fields.is_captain),
  }
  if (fields.review === 'insert' || fields.review === 'update') {
    await submitChangeRequest('hod_player', fields.review, fields.id ?? null, row)
    return { pending: true }
  }
  const rows = await unwrap(
    supabase.from('hod_players').upsert(row, { onConflict: 'id' }).select(),
    'this player',
  )
  return rows[0]
}

export async function deletePlayer(id) {
  await unwrap(supabase.from('hod_players').delete().eq('id', id).select(), 'this player')
}

export async function saveMatch(fields) {
  const rows = await unwrap(
    supabase
      .from('hod_matches')
      .upsert(
        {
          id: fields.id,
          sport_id: fields.sport_id,
          stage: fields.stage,
          slot: Number(fields.slot),
          home_team_id: fields.home_team_id || null,
          away_team_id: fields.away_team_id || null,
          starts_at: fields.starts_at || null,
          venue: fields.venue ? String(fields.venue).trim().slice(0, 80) : null,
          home_score: fields.home_score === '' || fields.home_score == null ? null : Number(fields.home_score),
          away_score: fields.away_score === '' || fields.away_score == null ? null : Number(fields.away_score),
          home_pens: fields.home_pens === '' || fields.home_pens == null ? null : Number(fields.home_pens),
          away_pens: fields.away_pens === '' || fields.away_pens == null ? null : Number(fields.away_pens),
          status: fields.status || 'scheduled',
          note: fields.note || null,
        },
        { onConflict: 'id' },
      )
      .select(),
    'this fixture',
  )
  return rows[0]
}

/**
 * The desk's save: compare-and-swap on `updated_at`.
 *
 * Returns the rows that matched. An empty array means another admin saved first, and the caller shows
 * the conflict rather than overwriting a score at the venue. `updated_by`/`updated_at` are set by a
 * trigger, never here — a client-supplied timestamp would let a save pass its own swap.
 */
export async function saveMatchResult({ id, seenUpdatedAt, patch }) {
  const { data, error } = await supabase
    .from('hod_matches')
    .update(patch)
    .eq('id', id)
    .eq('updated_at', seenUpdatedAt)
    .select()
  if (error) throw error
  return data ?? []
}

/**
 * Every segment for a set of matches in one read. The sport page draws a set ladder, a quarter box score or a
 * board grid per match, so asking per match would be a request per row on a page that already polls.
 */
async function fetchSegmentsForMatches(matchIds) {
  const ids = (matchIds ?? []).filter(Boolean)
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('hod_match_segments')
    .select('*')
    .in('match_id', ids)
    .order('segment_no', { ascending: true })
  if (error) throw error
  return data ?? []
}

export function useSportSegmentsQuery(matchIds) {
  const ids = (matchIds ?? []).filter(Boolean).sort()
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'segments', 'sport', ids.join(',')],
    queryFn: () => fetchSegmentsForMatches(ids),
    enabled: ids.length > 0,
  })
}

/**
 * The same compare-and-swap, for a write that is not a result: the clock, a period change, a correction.
 * Kept as one function with the result save because a clock write that skipped the swap could revert a score
 * another admin saved a second earlier.
 */
export async function saveMatchFields({ id, seenUpdatedAt, patch }) {
  return saveMatchResult({ id, seenUpdatedAt, patch })
}

// ---------- match events ----------

async function fetchMatchEvents(matchId) {
  const { data, error } = await supabase
    .from('hod_match_events')
    .select('*')
    .eq('match_id', matchId)
    .order('minute', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Every per-player stat row for one match. Whole-match rows only: a segment row is a period's slice. */
export function useMatchPlayerStatsQuery(matchId) {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'player-stats', matchId ?? 'none'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('hod_match_player_stats')
        .select('*')
        .eq('match_id', matchId)
        .is('segment_no', null)
      if (error) throw error
      return data ?? []
    },
    enabled: Boolean(matchId),
  })
}

/**
 * One player's line for one match.
 *
 * Not an upsert: the table's uniqueness is two partial indexes (null segment vs numbered segment), and
 * PostgREST can only name a constraint as an upsert arbiter. So an existing row is updated by id and a new
 * one is inserted; the index still refuses a second whole-match row for the same player.
 */
export async function savePlayerStats({ id = null, matchId, playerId, stats }) {
  const query = id
    ? supabase.from('hod_match_player_stats').update({ stats }).eq('id', id).select()
    : supabase
        .from('hod_match_player_stats')
        .insert({ match_id: matchId, player_id: playerId, segment_no: null, stats })
        .select()
  const { data, error } = await query
  if (error) throw error
  return (data ?? [])[0] ?? null
}

export async function deletePlayerStats(id) {
  await unwrap(supabase.from('hod_match_player_stats').delete().eq('id', id).select(), 'these player stats')
}

export const useSavePlayerStatsMutation = () => useHodMutation(savePlayerStats)
export const useDeletePlayerStatsMutation = () => useHodMutation(deletePlayerStats)

export function useMatchEventsQuery(matchId) {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'events', matchId ?? 'none'],
    queryFn: () => fetchMatchEvents(matchId),
    enabled: Boolean(matchId),
  })
}

async function fetchMatchSegments(matchId) {
  const { data, error } = await supabase
    .from('hod_match_segments')
    .select('*')
    .eq('match_id', matchId)
    .order('segment_no', { ascending: true })
  if (error) throw error
  return data ?? []
}

/** Halves, quarters, sets, boards or maps — whatever this sport's preset calls its segments. */
export function useMatchSegmentsQuery(matchId) {
  return useQuery({
    queryKey: [...HOD_QUERY_KEY, 'segments', matchId ?? 'none'],
    queryFn: () => fetchMatchSegments(matchId),
    enabled: Boolean(matchId),
    // The desk types into this sheet. A refetch on window focus would replace a half-filled quarter with the
    // last saved one, and the tap that follows would save the old numbers.
    refetchOnWindowFocus: false,
  })
}

/**
 * Replace a match's segment sheet (halves, quarters, sets, boards, maps). Rows are keyed by position, so a
 * segment removed on the desk is deleted here rather than left behind as a stale set nobody can see.
 *
 * This writes only the segments; the totals in `hod_matches` are saved by the desk's own Save, through the
 * same compare-and-swap as any other score. Two writes in one tap would leave the sheet and the result able
 * to disagree when the second one loses a race.
 */
export async function saveMatchSegments({ matchId, segments = [], reps = 2, roster = null }) {
  const number = (value) => {
    if (value === '' || value === null || value === undefined) return null
    const n = Number(value)
    return Number.isFinite(n) && n >= 0 ? n : null
  }

  // A blank segment is not stored: an empty row would render on the public page as a set with no score. A board
  // game's seats are the same idea — a row with seats but no derived total is still a recorded game.
  const rows = segments
    .map((row, index) => {
      const seats = cleanSeats(row.seats, { reps, roster })
      return {
        match_id: matchId,
        segment_no: index + 1,
        home: number(row.home),
        away: number(row.away),
        seats,
      }
    })
    .filter((row) => row.home !== null || row.away !== null || row.seats.length > 0)

  const kept = rows.map((row) => row.segment_no)
  let clear = supabase.from('hod_match_segments').delete().eq('match_id', matchId)
  if (kept.length > 0) clear = clear.not('segment_no', 'in', `(${kept.join(',')})`)
  const { error: clearError } = await clear
  if (clearError) throw clearError

  if (rows.length === 0) return []
  const { data, error } = await supabase
    .from('hod_match_segments')
    .upsert(rows, { onConflict: 'match_id,segment_no' })
    .select()
  if (error) throw error
  return data ?? []
}

export async function saveMatchEvent({ matchId, teamId, playerId, kind, minute, note }) {
  const rows = await unwrap(
    supabase
      .from('hod_match_events')
      .insert({
        match_id: matchId,
        team_id: teamId || null,
        player_id: playerId || null,
        kind,
        minute: minute === '' || minute == null ? null : Number(minute),
        note: note ? String(note).trim().slice(0, 120) : null,
      })
      .select(),
    'this match event',
  )
  return rows[0]
}

export async function deleteMatchEvent(id) {
  await unwrap(supabase.from('hod_match_events').delete().eq('id', id).select(), 'this match event')
}

export function useSaveMatchEventMutation() {
  return useHodMutation(saveMatchEvent)
}

export function useDeleteMatchEventMutation() {
  return useHodMutation(deleteMatchEvent)
}

export async function deleteMatch(id) {
  await unwrap(supabase.from('hod_matches').delete().eq('id', id).select(), 'this fixture')
}

/**
 * Write the fixtures a sport's format implies, without touching rows that already exist.
 *
 * Regenerating is a repair action, not a reset: a row that already has a kick-off, a venue or a score
 * is someone's work. Rows the generator wants that are missing are inserted; everything else is
 * reported as skipped so the admin knows why the count differs.
 */
export async function generateFixturesForSport({ sportId, teams, format, existingMatches = [] }) {
  const rows = generateFixtures({ sportId, teams, format })
  const wanted = new Set(rows.map((row) => `${row.stage}:${row.slot}`))

  // A format change leaves rows the new shape no longer has (four quarter-finals after moving from
  // K=8 to K=4). They are removed only when they hold no result and are not live, so a TBD-vs-TBD
  // orphan cannot appear on the public bracket while a played match is never touched.
  const stale = existingMatches.filter(
    (match) =>
      !wanted.has(`${match.stage}:${match.slot}`) &&
      match.status !== 'live' &&
      match.home_score == null &&
      match.away_score == null,
  )
  for (const match of stale) {
    const { error } = await supabase.from('hod_matches').delete().eq('id', match.id)
    if (error) throw error
  }

  const seen = new Set(existingMatches.map((match) => `${match.stage}:${match.slot}`))
  const missing = rows.filter((row) => !seen.has(`${row.stage}:${row.slot}`))
  if (missing.length === 0) return { inserted: 0, skipped: rows.length, removed: stale.length }

  const { data, error } = await supabase.from('hod_matches').insert(missing).select()
  if (error) throw error
  return {
    inserted: data?.length ?? 0,
    skipped: rows.length - missing.length,
    removed: stale.length,
  }
}

/**
 * Fill every knockout side the results now decide. Returns how many rows changed, which is what makes
 * the button honest: zero means the bracket was already up to date.
 */
export async function fillBracket({ teams, format, matches, preset }) {
  // The qualifiers come from the sport's own table: a basketball group is ordered on 2/1, not 3/1/0.
  const changes = deriveBracket({ teams, format, matches, rules: matchRules(preset) })
  let updated = 0
  for (const change of changes) {
    const { id, ...patch } = change
    const { error } = await supabase.from('hod_matches').update(patch).eq('id', id)
    if (error) throw error
    updated += 1
  }
  return updated
}

export async function savePlacement(fields) {
  const rows = await unwrap(
    supabase
      .from('hod_placements')
      .upsert(
        {
          id: fields.id,
          sport_id: fields.sport_id,
          team_id: fields.team_id,
          place: Number(fields.place),
        },
        { onConflict: 'id' },
      )
      .select(),
    'this placement',
  )
  return rows[0]
}

/**
 * One four-level table: the game row, then its four seats.
 *
 * The seats are replaced wholesale rather than upserted. There are four of them and their identity is the
 * place the level finished in, which changes on a correction — a seat edit that kept the old row would trip
 * the unique place index instead of moving the level.
 */
export async function saveBoardGame(fields) {
  const id = fields.id ?? crypto.randomUUID()
  await unwrap(
    supabase
      .from('hod_board_games')
      .upsert(
        {
          id,
          sport_id: fields.sport_id,
          played_at: fields.played_at || new Date().toISOString(),
          note: fields.note ? String(fields.note).trim().slice(0, 120) : null,
        },
        { onConflict: 'id' },
      )
      .select(),
    'this board game',
  )

  await unwrap(supabase.from('hod_board_seats').delete().eq('game_id', id), 'these seats')

  const seats = (fields.seats ?? [])
    .filter((seat) => seat?.team_id)
    .map((seat) => ({
      id: crypto.randomUUID(),
      game_id: id,
      team_id: seat.team_id,
      place: seat.place === '' || seat.place == null ? null : Number(seat.place),
      score: seat.score === '' || seat.score == null ? null : Number(seat.score),
    }))
  if (seats.length > 0) {
    await unwrap(supabase.from('hod_board_seats').insert(seats).select(), 'these seats')
  }
  return { id }
}

export async function deleteBoardGame(id) {
  await unwrap(supabase.from('hod_board_games').delete().eq('id', id).select(), 'this board game')
}

export async function deletePlacement(id) {
  await unwrap(supabase.from('hod_placements').delete().eq('id', id).select(), 'this placement')
}

// Sponsor logos are already hosted somewhere: a storage bucket would add upload UI, policies and
// cleanup for no gain over a URL. Only https is accepted, the same rule every other image URL uses.
export async function saveSponsor(fields) {
  const logo = String(fields.logo_url || '').trim()
  if (logo && !/^https:\/\//i.test(logo)) throw new Error('A sponsor logo must be an https URL.')
  const link = String(fields.link_url || '').trim()
  if (link && !/^https:\/\//i.test(link)) throw new Error('A sponsor link must be an https URL.')

  const rows = await unwrap(
    supabase
      .from('hod_sponsors')
      .upsert(
        {
          id: fields.id,
          edition_id: fields.edition_id,
          name: String(fields.name || '').trim().slice(0, 80),
          logo_url: logo || null,
          link_url: link || null,
          sort: Number(fields.sort) || 0,
        },
        { onConflict: 'id' },
      )
      .select(),
    'this sponsor',
  )
  return rows[0]
}

export async function deleteSponsor(id) {
  await unwrap(supabase.from('hod_sponsors').delete().eq('id', id).select(), 'this sponsor')
}

function useHodMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: HOD_QUERY_KEY }),
  })
}

export const useSaveEditionMutation = () => useHodMutation(saveEdition)
export const useDeleteEditionMutation = () => useHodMutation(deleteEdition)
export const useMakeEditionCurrentMutation = () => useHodMutation(makeEditionCurrent)
export const useSaveSportMutation = () => useHodMutation(saveSport)
export const useDeleteSportMutation = () => useHodMutation(deleteSport)
export const useSaveTeamMutation = () => useHodMutation(saveTeam)
export const useSavePlayerMutation = () => useHodMutation(savePlayer)
export const useDeletePlayerMutation = () => useHodMutation(deletePlayer)
export const useSaveMatchMutation = () => useHodMutation(saveMatch)
export const useDeleteMatchMutation = () => useHodMutation(deleteMatch)
export const useGenerateFixturesMutation = () => useHodMutation(generateFixturesForSport)
export const useFillBracketMutation = () => useHodMutation(fillBracket)
export const useSavePlacementMutation = () => useHodMutation(savePlacement)
export const useDeletePlacementMutation = () => useHodMutation(deletePlacement)
export const useSaveBoardGameMutation = () => useHodMutation(saveBoardGame)
export const useDeleteBoardGameMutation = () => useHodMutation(deleteBoardGame)
export const useSaveSponsorMutation = () => useHodMutation(saveSponsor)
export const useDeleteSponsorMutation = () => useHodMutation(deleteSponsor)
