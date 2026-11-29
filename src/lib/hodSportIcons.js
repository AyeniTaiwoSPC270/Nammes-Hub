// The closed list of sport icons, because an icon the font was not asked to load renders as its own
// name in text on the public page. `index.html`'s `icon_names=` is the authority; `hodSportIcons.test.js`
// holds this list against it, the same way the calendar's `KIND_ICON_CHOICES` is held.
export const HOD_SPORT_ICONS = [
  'directions_run',
  'extension',
  'flag',
  'groups',
  'pool',
  'scoreboard',
  'spellcheck',
  'sports_basketball',
  'sports_cricket',
  'sports_esports',
  'sports_handball',
  'sports_soccer',
  'sports_tennis',
  'sports_volleyball',
  'sprint',
  'stadium',
  'strategy',
  'target',
  'trophy',
]

export const DEFAULT_SPORT_ICON = 'trophy'

export function isHodSportIcon(name) {
  return HOD_SPORT_ICONS.includes(name)
}
