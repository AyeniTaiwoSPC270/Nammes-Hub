// The ten HOD Games sports, described once.
//
// The docx is a football specification; chess has boards, volleyball has sets, Call of Duty has maps and
// scrabble has a points total. Rather than ten screens that each answer "what is a result", a sport is a
// preset: how a match breaks into segments, how a match score is derived, what its table means, which
// stat columns it records and what its prediction card asks for. The public pages, the desk and the
// standings all read this module, so a sport cannot be a table on one screen and a scoreline on another.
//
// Pure: no `window`, no Supabase client, no Node built-ins. `src/` imports it by relative path.

export const PRESET_SLUGS = [
  'athletics',
  'basketball',
  'chess',
  'cod',
  'efootball',
  'fifa',
  'football',
  'ludo',
  'scrabble',
  'volleyball',
]

/**
 * One preset per sport.
 *
 * `segments.count` is how many the desk shows by default, `max` is the most a match can have (basketball
 * overtime, a second leg). `bestOf` marks a match whose score is segments won rather than points scored.
 * `target` is the winning score inside one segment (a volleyball set), which is a label on the desk, never
 * a rule the page enforces — the desk can record 26-24.
 *
 * Table points follow each sport's own convention, not one "3 for a win": basketball is 2/1, volleyball
 * awards a losing bonus point for a 2-3 set defeat, chess counts board points as the for/against column and
 * match points 2/1/0.
 */
export const PRESETS = {
  football: {
    slug: 'football',
    label: 'Football',
    representatives: 11,
    icon: 'sports_soccer',
    segments: { label: 'Half', count: 2, max: 4, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: true,
    table: {
      win: 3,
      draw: 1,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'drawn', label: 'D' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'GF' },
        { key: 'ga', label: 'GA' },
        { key: 'gd', label: 'GD', signed: true },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'goals', label: 'Goals' },
      { key: 'assists', label: 'Assists' },
      { key: 'shots', label: 'Shots' },
      { key: 'onTarget', label: 'On target' },
      { key: 'keyPasses', label: 'Key passes' },
      { key: 'bigChances', label: 'Big chances' },
      { key: 'dribbles', label: 'Dribbles' },
      { key: 'tackles', label: 'Tackles' },
      { key: 'saves', label: 'Saves' },
    ],
  },

  basketball: {
    slug: 'basketball',
    label: 'Basketball',
    representatives: 5,
    icon: 'sports_basketball',
    // A level match goes to overtime, so a quarter count is a default and `max` is headroom.
    segments: { label: 'Quarter', count: 4, max: 6, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: false,
    table: {
      win: 2,
      draw: 0,
      loss: 1,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'PF' },
        { key: 'ga', label: 'PA' },
        { key: 'gd', label: 'PD', signed: true },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'points', label: 'Points' },
      { key: 'rebounds', label: 'Rebounds' },
      { key: 'assists', label: 'Assists' },
      { key: 'steals', label: 'Steals' },
      { key: 'blocks', label: 'Blocks' },
      { key: 'fouls', label: 'Fouls' },
    ],
  },

  volleyball: {
    slug: 'volleyball',
    label: 'Volleyball',
    representatives: 6,
    icon: 'sports_volleyball',
    // Best of five: the match score is sets won, not the sum of set points (25-23 + 19-25 + ... is noise).
    segments: { label: 'Set', count: 5, max: 5, bestOf: 5, target: 25, lastTarget: 15 },
    total: 'segmentsWon',
    draw: false,
    table: {
      win: 3,
      draw: 0,
      loss: 0,
      // FIVB: a 2-3 defeat still earns a point. It is the one table in this list that pays a loser.
      bonus: { minSetsFor: 2, points: 1 },
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'SW' },
        { key: 'ga', label: 'SL' },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'points', label: 'Points' },
      { key: 'aces', label: 'Aces' },
      { key: 'blocks', label: 'Blocks' },
      { key: 'digs', label: 'Digs' },
      { key: 'assists', label: 'Assists' },
    ],
  },

  chess: {
    slug: 'chess',
    label: 'Chess',
    representatives: 5,
    icon: 'strategy',
    // A board is a segment: board points (1, ½, 0) sum to the team score, so 3.5 - 1.5 is a real result.
    segments: { label: 'Board', count: 5, max: 9, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: true,
    table: {
      win: 2,
      draw: 1,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'drawn', label: 'D' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'Board pts' },
        { key: 'ga', label: 'Conceded' },
        { key: 'points', label: 'Match pts', strong: true },
      ],
    },
    prediction: 'outcome',
    stats: [
      { key: 'boards', label: 'Boards' },
      { key: 'wins', label: 'Board wins' },
      { key: 'draws', label: 'Board draws' },
    ],
  },

  scrabble: {
    slug: 'scrabble',
    label: 'Scrabble',
    representatives: 2,
    icon: 'spellcheck',
    // A game's team total is the sum of its players' scores, recorded on the player stat sheet.
    segments: { label: 'Game', count: 1, max: 3, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: true,
    table: {
      win: 2,
      draw: 1,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'drawn', label: 'D' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'PF' },
        { key: 'ga', label: 'PA' },
        { key: 'gd', label: 'PD', signed: true },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'points', label: 'Score' },
      { key: 'bingos', label: 'Bingos' },
      { key: 'bestWord', label: 'Best word', type: 'text' },
    ],
  },

  ludo: {
    slug: 'ludo',
    label: 'Ludo',
    representatives: 2,
    icon: 'casino',
    // One game per segment; the desk records the finishing points each level earned in that game.
    segments: { label: 'Game', count: 3, max: 5, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: false,
    table: {
      win: 3,
      draw: 0,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'Game pts' },
        { key: 'ga', label: 'Conceded' },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'winner',
    stats: [{ key: 'points', label: 'Game points' }],
  },

  fifa: {
    slug: 'fifa',
    label: 'FIFA',
    representatives: 1,
    icon: 'sports_esports',
    // Console football: one or two legs, a level leg can be decided on penalties.
    segments: { label: 'Leg', count: 2, max: 2, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: true,
    table: {
      win: 3,
      draw: 1,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'drawn', label: 'D' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'GF' },
        { key: 'ga', label: 'GA' },
        { key: 'gd', label: 'GD', signed: true },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'goals', label: 'Goals' },
      { key: 'assists', label: 'Assists' },
      { key: 'shots', label: 'Shots' },
      { key: 'saves', label: 'Saves' },
    ],
  },

  efootball: {
    slug: 'efootball',
    label: 'eFootball',
    representatives: 1,
    icon: 'sports_esports',
    segments: { label: 'Leg', count: 2, max: 2, bestOf: null, target: null, lastTarget: null },
    total: 'sum',
    draw: true,
    table: {
      win: 3,
      draw: 1,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'drawn', label: 'D' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'GF' },
        { key: 'ga', label: 'GA' },
        { key: 'gd', label: 'GD', signed: true },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'score',
    stats: [
      { key: 'goals', label: 'Goals' },
      { key: 'assists', label: 'Assists' },
      { key: 'shots', label: 'Shots' },
      { key: 'saves', label: 'Saves' },
    ],
  },

  cod: {
    slug: 'cod',
    label: 'Call of Duty',
    representatives: 4,
    icon: 'military_tech',
    // A series is best of five maps; the match score is maps won, the map row carries the round score.
    segments: { label: 'Map', count: 5, max: 5, bestOf: 5, target: null, lastTarget: null },
    total: 'segmentsWon',
    draw: false,
    table: {
      win: 3,
      draw: 0,
      loss: 0,
      bonus: null,
      columns: [
        { key: 'played', label: 'P' },
        { key: 'won', label: 'W' },
        { key: 'lost', label: 'L' },
        { key: 'gf', label: 'MW' },
        { key: 'ga', label: 'ML' },
        { key: 'points', label: 'Pts', strong: true },
      ],
    },
    prediction: 'winner',
    stats: [
      { key: 'kills', label: 'Kills' },
      { key: 'deaths', label: 'Deaths' },
      { key: 'assists', label: 'Assists' },
      { key: 'objective', label: 'Objective' },
    ],
  },

  athletics: {
    slug: 'athletics',
    label: 'Athletics',
    representatives: 1,
    icon: 'directions_run',
    // No head-to-head matches: an event's finishing order is the result, so the table is the edition table.
    segments: { label: 'Event', count: 0, max: 0, bestOf: null, target: null, lastTarget: null },
    total: 'placement',
    draw: false,
    table: {
      win: 0,
      draw: 0,
      loss: 0,
      bonus: null,
      columns: [],
    },
    prediction: 'winner',
    stats: [
      { key: 'mark', label: 'Time / distance', type: 'text' },
      { key: 'place', label: 'Place' },
    ],
  },
}

/** An unknown slug falls back to football rather than rendering a sport with no rules. */
export function cleanPreset(value) {
  return typeof value === 'string' && Object.hasOwn(PRESETS, value) ? value : 'football'
}

export function presetFor(value) {
  return PRESETS[cleanPreset(value)]
}

/**
 * How many people a level fields. It is only a default — `hod_sports.representatives` wins, because an admin
 * who runs two reps a level in scrabble must not be overruled by the preset.
 */
export function defaultRepresentatives(value) {
  return presetFor(value).representatives
}

/** 0 and "many" both become 1: a sport with no seats has no score box to label. */
export function cleanRepresentatives(value, fallback = 1) {
  const n = Math.round(Number(value))
  const base = Number.isFinite(n) && n >= 1 ? n : Math.round(Number(fallback)) || 1
  return Math.max(1, Math.min(15, base))
}

/** The word for one seat in this sport: a chess level fields five *boards*, ludo two *reps*. */
export function representativeLabel(value) {
  const slug = cleanPreset(value)
  if (slug === 'chess') return 'Board'
  if (slug === 'scrabble' || slug === 'ludo') return 'Rep'
  if (slug === 'athletics') return 'Athlete'
  return 'Player'
}

/** '5 players', '5 boards', '2 reps' — the noun a squad count is printed with. */
export function representativeNoun(value, count = 2) {
  const label = representativeLabel(value).toLowerCase()
  return Number(count) === 1 ? label : `${label}s`
}

/**
 * The columns a squad card shows. Football's No./Position/Captain trio is not every sport's: a chess level
 * fields boards, a scrabble level reps, and athletics has events rather than positions. The form hides a
 * field the sport cannot fill, and the list stops printing a jersey number a board game never had.
 */
export function squadFields(value) {
  const slug = cleanPreset(value)
  switch (slug) {
    case 'football':
      return { number: 'No.', role: 'Position', rolePlaceholder: 'Goalkeeper', captain: true }
    case 'basketball':
      return { number: 'No.', role: 'Position', rolePlaceholder: 'Point guard', captain: true }
    case 'volleyball':
      return { number: 'No.', role: 'Position', rolePlaceholder: 'Setter', captain: true }
    // One gamer a level: there is no position to name and nobody to make captain.
    case 'fifa':
    case 'efootball':
      return { number: 'No.', role: null, rolePlaceholder: '', captain: false }
    case 'cod':
      return { number: null, role: 'Role', rolePlaceholder: 'Slayer', captain: true }
    case 'chess':
      return { number: 'Board', role: null, rolePlaceholder: '', captain: false }
    case 'athletics':
      return { number: null, role: 'Event', rolePlaceholder: '100m', captain: false }
    default:
      // Scrabble and ludo field reps at a table, not a numbered team.
      return { number: null, role: null, rolePlaceholder: '', captain: false }
  }
}

/** '#7' for a team sheet, 'Board 2' for a chess level, nothing where the sport has no numbers. */
export function squadNumber(value, number) {
  const n = Number(number)
  if (!Number.isInteger(n) || n < 1) return null
  const label = squadFields(value).number
  if (label === 'Board') return `Board ${n}`
  if (label === 'No.') return `#${n}`
  return null
}

/**
 * What a match's start time is called: "Kick-off", "Tip-off", "Start". A chess board and a scrabble
 * table do not kick off, and the fixture screens were saying they did.
 */
export function startLabel(value) {
  const slug = cleanPreset(value)
  if (slug === 'football' || slug === 'fifa' || slug === 'efootball') return 'Kick-off'
  if (slug === 'basketball') return 'Tip-off'
  return 'Start'
}

/** The venue example a new fixture's box is filled with, so chess is not promised a pitch. */
export function venuePlaceholder(value) {
  const slug = cleanPreset(value)
  if (slug === 'football' || slug === 'fifa' || slug === 'efootball') return 'Pitch A'
  if (slug === 'basketball' || slug === 'volleyball') return 'Court A'
  if (slug === 'chess' || slug === 'scrabble' || slug === 'ludo') return 'Table 3'
  if (slug === 'cod') return 'Server'
  if (slug === 'athletics') return 'Track'
  return 'Venue'
}

/** One line in the sport's own vocabulary, for the card on the hub. */
export function presetSummary(value) {
  const preset = presetFor(value)
  switch (preset.slug) {
    case 'football':
      return `${preset.representatives} a side`
    case 'basketball':
      return `${preset.representatives} a side · 4 quarters`
    case 'volleyball':
      return `Best of ${preset.segments.bestOf}`
    case 'chess':
      return `${preset.representatives} boards a level`
    case 'scrabble':
      return `${preset.representatives} reps a level`
    case 'ludo':
      return `4 at a table · ${preset.representatives} a level`
    case 'fifa':
      return 'Two legs'
    case 'efootball':
      return 'Knockout ladder'
    case 'cod':
      return `Best of ${preset.segments.bestOf} maps`
    case 'athletics':
      return 'Placings, no fixtures'
    default:
      return preset.label
  }
}

/** The standings rules a preset asks for. `bonus` is a losing point, as volleyball's 2-3 defeat. */
export function matchRules(value) {
  const preset = presetFor(value)
  return {
    win: preset.table.win,
    draw: preset.table.draw,
    loss: preset.table.loss,
    drawAllowed: preset.draw,
    bonus: preset.table.bonus ?? null,
  }
}

/**
 * The clock a new sport starts on. Football's half is 30 minutes in this edition (the seed's 45 is the
 * classroom example), console football is 6, and a board game, a volleyball match and a race have no clock.
 */
const PRESET_CLOCK = {
  football: { periods: 2, minutes: 30 },
  basketball: { periods: 4, minutes: 10 },
  fifa: { periods: 2, minutes: 6 },
  efootball: { periods: 2, minutes: 6 },
}

export function presetClock(value) {
  return PRESET_CLOCK[cleanPreset(value)] ?? { periods: 0, minutes: 0 }
}

/** The default name a new sport gets when it is created from its preset. */
export function presetLabel(value) {
  return presetFor(value).label
}

/**
 * One match total from its segments.
 *
 * `sum` adds the points each segment was won by (chess boards, basketball quarters, scrabble games).
 * `segmentsWon` counts the segments taken, because a volleyball match is 3-1 whatever the set scores were.
 * A segment with either side unrecorded is skipped rather than counted as 0-0: a half-entered map must not
 * read as a drawn map.
 */
export function segmentTotals(presetSlug, segments = []) {
  const preset = presetFor(presetSlug)
  // `Number(null)` and `Number('')` are both 0, so an empty box would look like a score of nil.
  const recorded = (value) =>
    value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  const rows = (Array.isArray(segments) ? segments : []).filter(
    (row) => recorded(row?.home) && recorded(row?.away),
  )
  if (rows.length === 0) return null

  if (preset.total === 'segmentsWon') {
    let home = 0
    let away = 0
    for (const row of rows) {
      const h = Number(row.home)
      const a = Number(row.away)
      if (h > a) home += 1
      else if (a > h) away += 1
    }
    return { home, away }
  }

  let home = 0
  let away = 0
  for (const row of rows) {
    home += Number(row.home)
    away += Number(row.away)
  }
  // A board point is a half, and 0.5 + 0.5 should print as 1 rather than 1.0000000000000002.
  return { home: Math.round(home * 10) / 10, away: Math.round(away * 10) / 10 }
}

/** 3.5 stays 3.5; 3 displays as 3 rather than 3.0. */
export function formatScore(value) {
  // `Number(null)` is 0, which would print an unplayed match as nil-nil.
  if (value === null || value === undefined || value === '') return '–'
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10)
}

/** The label above a score box on the desk: "Score", "Sets", "Board points", "Map score". */
export function scoreLabel(value) {
  const preset = presetFor(value)
  if (preset.total === 'segmentsWon') return `${preset.segments.label}s won`
  if (preset.slug === 'chess') return 'Board points'
  if (preset.slug === 'scrabble') return 'Score'
  if (preset.slug === 'ludo') return 'Game points'
  return 'Score'
}

/** "Halves", "Quarters", "Boards" — the heading over a match's segment list. */
export function segmentPlural(value) {
  const label = presetFor(value).segments.label
  const plurals = {
    Half: 'Halves',
    Quarter: 'Quarters',
    Set: 'Sets',
    Board: 'Boards',
    Game: 'Games',
    Leg: 'Legs',
    Map: 'Maps',
    Event: 'Events',
  }
  return plurals[label] ?? `${label}s`
}

/** The segment column headings, e.g. `Set 1 … Set 5`, matching the preset's default count. */
export function segmentLabels(value, count) {
  const preset = presetFor(value)
  const total = Math.max(0, Math.min(9, Number(count) || preset.segments.count || 0))
  return Array.from({ length: total }, (_, index) => `${preset.segments.label} ${index + 1}`)
}

/** A full point in one segment (chess 1, volleyball 25) — a hint on the desk, never a hard cap. */
export function segmentTarget(value) {
  const preset = presetFor(value)
  return preset.segments.target ?? null
}
