// Which page a sport renders.
//
// The presets gave each sport its own rules but every sport page still drew the same tree: a header, a table,
// a fixture list, a squads card and a bracket. Scrabble read as football with a PF/PA column. A chess match is
// five boards, a volleyball match is a set chain, a Call of Duty series is five maps and athletics has no
// fixtures at all, so the page composition is part of the sport, not a table setting.
//
// Pure: no `window`, no Supabase, no Node built-ins. The dispatcher and the tests read the same map, so a
// preset cannot be added without a layout and a section list.

export const SPORT_LAYOUT = {
  football: 'matchday',
  basketball: 'boxscore',
  volleyball: 'setladder',
  chess: 'boards',
  scrabble: 'wordboard',
  ludo: 'gamepoints',
  fifa: 'tiecard',
  efootball: 'ladder',
  cod: 'mapseries',
  athletics: 'eventsheet',
}

/**
 * The sections a layout renders, in order. `headline`, `table`, `fixtures` and `bracket` are the compositions
 * that already exist; the sport-specific ones (`boxscore`, `setladder`, `boards`, …) are what make the page
 * that sport rather than the last sport.
 *
 * eFootball has no league table because its format is knockout, and athletics has neither fixtures nor a bracket
 * — its result is a finishing order. Those omissions are the point, so they are listed here rather than decided
 * inside a component.
 */
export const SPORT_SECTIONS = {
  matchday: ['headline', 'table', 'fixtures', 'bracket', 'squads'],
  boxscore: ['boxscore', 'table', 'fixtures'],
  setladder: ['setladder', 'table', 'fixtures'],
  boards: ['boards', 'table', 'fixtures'],
  wordboard: ['wordboard', 'table', 'fixtures'],
  gamepoints: ['gamepoints', 'table', 'fixtures'],
  tiecard: ['tiecard', 'table', 'fixtures', 'bracket'],
  ladder: ['fixtures', 'bracket'],
  mapseries: ['mapseries', 'table', 'fixtures'],
  eventsheet: ['eventsheet'],
}

/** The layout id for a sport row (or a preset slug). Unknown sports fall back to football, like `presetFor`. */
export function sportLayout(sport) {
  const slug = typeof sport === 'string' ? sport : sport?.preset
  return SPORT_LAYOUT[slug] ?? SPORT_LAYOUT.football
}

export function sportSections(sport) {
  const layout = sportLayout(sport)
  return SPORT_SECTIONS[layout] ?? SPORT_SECTIONS.matchday
}

/** Whether the layout owns a section, so a page can ask instead of hard-coding a layout id. */
export function sportHasSection(sport, section) {
  return sportSections(sport).includes(section)
}
