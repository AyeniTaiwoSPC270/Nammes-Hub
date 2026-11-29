// Per-player match statistics, kept honest by the preset.
//
// A football match has goals, assists and cards; a chess board has none of those, and asking for them would
// put a "goals" box on a page that draws no goals. The list below is therefore per preset, and a preset
// without an entry (chess, ludo — where the board itself is the result) simply has no per-player stats.
//
// Only counted things live here. A mark or a placing is a result, not a tally, and nothing in this module
// can change a score: `hod_match_player_stats` is read by the Players page and shown under a lineup, while
// the match total stays in `hod_matches`.

export const PLAYER_STAT_FIELDS = {
  football: [
    { key: 'goals', label: 'Goals' },
    { key: 'assists', label: 'Assists' },
    { key: 'yellow', label: 'Yellow cards' },
    { key: 'red', label: 'Red cards' },
  ],
  basketball: [
    { key: 'points', label: 'Points' },
    { key: 'rebounds', label: 'Rebounds' },
    { key: 'assists', label: 'Assists' },
  ],
  volleyball: [
    { key: 'points', label: 'Points' },
    { key: 'aces', label: 'Aces' },
    { key: 'blocks', label: 'Blocks' },
  ],
  fifa: [{ key: 'goals', label: 'Goals' }],
  efootball: [{ key: 'goals', label: 'Goals' }],
  cod: [
    { key: 'kills', label: 'Kills' },
    { key: 'deaths', label: 'Deaths' },
  ],
  scrabble: [{ key: 'score', label: 'Score' }],
  // Deliberately empty: a chess board's 1 / ½ / 0 is the match's segment, and a ludo placing is the
  // board's result. A per-player tally here would be a second copy of the answer.
  chess: [],
  ludo: [],
  athletics: [],
}

/** The fields a sport records per player. An unknown preset gets none rather than football's list. */
export function playerStatFields(preset) {
  return PLAYER_STAT_FIELDS[preset] ?? []
}

/**
 * A stored `stats` object, cut down to the fields this sport actually has.
 *
 * A sport changed under an existing row (football to chess) would otherwise leave `goals: 3` on a page that
 * no longer shows goals, and the value would reappear if the preset were switched back. Values are whole
 * numbers 0–99: a tally is a count, and the column is jsonb, so nothing else would stop `"lots"` or `-2`.
 */
export function cleanPlayerStats(input, preset) {
  const fields = playerStatFields(preset)
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const cleaned = {}
  for (const field of fields) {
    const value = Number(source[field.key])
    if (!Number.isFinite(value) || value <= 0) continue
    cleaned[field.key] = Math.min(99, Math.round(value))
  }
  return cleaned
}

/** The non-empty entries of a stat line, ready to render: `[{ label: 'Goals', value: 2 }]`. */
export function playerStatLine(stats, preset) {
  const cleaned = cleanPlayerStats(stats, preset)
  return playerStatFields(preset)
    .filter((field) => cleaned[field.key] != null)
    .map((field) => ({ key: field.key, label: field.label, value: cleaned[field.key] }))
}

/** True when a row holds something worth showing, so an empty panel is not rendered under every player. */
export function hasPlayerStats(stats, preset) {
  return playerStatLine(stats, preset).length > 0
}
