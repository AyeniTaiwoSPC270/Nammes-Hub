// The closed list of match-event kinds. The database check constraint, the desk's buttons and the timeline's
// icons all read this one list, and every icon here is already in `index.html`'s `icon_names=`: an icon the font
// was not asked to load renders as its own name in the middle of a scoreline.

export const HOD_EVENT_KINDS = [
  { value: 'goal', label: 'Goal', icon: 'sports_soccer' },
  { value: 'own_goal', label: 'Own goal', icon: 'sports_soccer' },
  { value: 'penalty', label: 'Penalty', icon: 'target' },
  { value: 'yellow', label: 'Yellow card', icon: 'flag' },
  { value: 'red', label: 'Red card', icon: 'flag' },
  { value: 'point', label: 'Point', icon: 'star' },
  { value: 'set', label: 'Set won', icon: 'scoreboard' },
  { value: 'note', label: 'Note', icon: 'notes' },
]

const BY_VALUE = new Map(HOD_EVENT_KINDS.map((kind) => [kind.value, kind]))

export function eventKind(value) {
  return BY_VALUE.get(value) ?? BY_VALUE.get('note')
}

/** The kinds that put a number on the board, so the timeline can mark them in the accent colour. */
export const SCORING_EVENT_KINDS = ['goal', 'own_goal', 'penalty', 'point', 'set']

export function isScoringEvent(kind) {
  return SCORING_EVENT_KINDS.includes(kind)
}

/** 'Goal · 34' — the minute is optional, because a note added after the fact has no clock. */
export function eventTitle(event) {
  const label = eventKind(event?.kind).label
  return event?.minute == null ? label : `${label} · ${event.minute}'`
}
