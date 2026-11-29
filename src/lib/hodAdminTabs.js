// The admin screens are tabs on /admin/hod-games, not routes. Data rather than JSX, so the shell and the
// tests read the same list — the calendar's precedent.
export const HOD_TABS = [
  {
    id: 'edition',
    label: 'Edition',
    description: 'Name, dates and the 1st/2nd/3rd points scale that decides the overall cup.',
  },
  {
    id: 'sports',
    label: 'Sports',
    description: 'Add each sport and choose how it runs: group plus knockout, a league, or a recorded order.',
  },
  {
    id: 'squads',
    label: 'Squads',
    description: 'One team per level in each sport, its representatives and its captain. A seeded level skips the group.',
  },
  {
    id: 'fixtures',
    label: 'Fixtures',
    description: 'Generate the format into fixtures, then edit any row by hand. Regenerating never deletes a result.',
  },
  {
    id: 'desk',
    label: 'Desk',
    description: 'Score matches from a phone at the venue. Saving checks that nobody else saved first.',
  },
  {
    id: 'fans',
    label: 'Fans',
    description: 'Player of the Match moderation, the prediction league and each fixture’s photo album link.',
  },
  {
    id: 'sponsors',
    label: 'Sponsors',
    description: 'The logos shown under the public page. A logo is an https URL, not an upload.',
  },
  {
    id: 'awards',
    label: 'Awards',
    description: 'The organiser-chosen awards (MVP, sportsmanship). The champion, golden boot and fan favourite are computed for you.',
  },
]

export const DEFAULT_HOD_TAB = 'edition'

export function normalizeHodTab(value) {
  // Exact match only: ?tab=Desk would otherwise land on a working screen with no tab highlighted.
  return HOD_TABS.some((tab) => tab.id === value) ? value : DEFAULT_HOD_TAB
}
