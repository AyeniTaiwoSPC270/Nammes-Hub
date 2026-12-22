// Everything in /admin an admin can jump to, as data. The Ctrl/Cmd+K palette searches this list
// instantly, before any record query leaves the browser.
//
// Sections come from adminSections.js and tabs from each screen's own tab module, so a new tab or
// tile appears in search without a second list to update. The few entries that are neither (a
// sub-screen such as Quiz Battles) live in EXTRA_DESTINATIONS.
import { ADMIN_SECTIONS } from './adminSections'
import { CALENDAR_TABS } from './adminCalendarTabs'
import { CONTENT_TABS } from './adminContentTabs'
import { MERCH_TABS } from './adminMerchTabs'
import { HOD_TABS } from '../../../lib/hodAdminTabs'

// Words an admin might use for a screen whose tile label does not contain them. Kept beside the
// section list rather than inside it so ADMIN_SECTIONS stays the dashboard's shape.
const SECTION_KEYWORDS = {
  '/admin/analytics': 'traffic visits page views numbers stats reporting',
  '/admin/home': 'hero welcome president landing slideshow',
  '/admin/links': 'footer substack instagram whatsapp social newsletter',
  '/admin/banners': 'header header image page title subtitle masthead',
  '/admin/handbook': 'manual pdf download book',
  '/admin/news': 'articles posts stories publish',
  '/admin/spotlight': 'celebrate people alumni nominations profiles feature',
  '/admin/blog': 'writers articles drafts approve posts',
  '/admin/events': 'event gallery photos schedule',
  '/admin/calendar': 'academic senate dates exams registration semester session',
  '/admin/hod-games': 'sports tournament fixtures squads players desk fans sponsors awards',
  '/admin/merch': 'store shop orders receipts payments items preorder pickup',
  '/admin/resources': 'files drive materials downloads',
  '/admin/opportunities': 'scholarships internships jobs deadlines',
  '/admin/excos': 'executives team directory photos',
  '/admin/users': 'accounts students profiles matric admins access ban disable',
  '/admin/security': 'two factor 2fa mfa password login',
  '/admin/system': 'errors logs health admin activity',
  '/admin/messages': 'contact form feedback reports inbox',
  '/admin/outlines': 'courses lecturers topics past questions',
  '/admin/submissions': 'pending contributions approve review',
  '/admin/timetables': 'classes exam timetable lecture venue',
  '/admin/forms': 'rsvp survey application responses',
  '/admin/awards': 'nominate curate vote reveal nominees season',
  '/admin/quizzes': 'live quiz kahoot host game questions',
  '/admin/cbt': 'exam practice question bank courses',
  '/admin/broadcasts': 'email announcement send',
  '/admin/email-templates': 'email html design preview',
  '/admin/reviews': 'approve reject pending changes requests',
  '/admin/holidays': 'season christmas theme palette greeting snow',
}

const TAB_GROUPS = [
  {
    path: '/admin/calendar',
    label: 'Calendar',
    tabs: CALENDAR_TABS,
    keywords: 'academic senate',
  },
  {
    path: '/admin/news',
    label: 'News',
    tabs: CONTENT_TABS,
    keywords: 'articles posts stories',
  },
  {
    path: '/admin/events',
    label: 'Events',
    tabs: CONTENT_TABS,
    keywords: 'events gallery',
  },
  {
    path: '/admin/merch',
    label: 'Merch',
    tabs: MERCH_TABS,
    keywords: 'store shop',
  },
  {
    path: '/admin/hod-games',
    label: 'HOD Games',
    tabs: HOD_TABS,
    keywords: 'sports tournament',
  },
]

const EXTRA_DESTINATIONS = [
  {
    href: '/admin/quizzes/new',
    label: 'New quiz',
    group: 'Actions',
    icon: 'quiz',
    description: 'Start a blank live quiz and add its questions.',
    keywords: 'create build host',
  },
  {
    href: '/admin/quizzes/battles',
    label: 'Quiz battles',
    group: 'Actions',
    icon: 'sports_esports',
    description: 'Oversee one-on-one quiz battles.',
    keywords: 'duel battles',
  },
  {
    href: '/admin/forms/new',
    label: 'New form',
    group: 'Actions',
    icon: 'checklist',
    description: 'Build a new RSVP, survey or application form.',
    keywords: 'create build',
  },
  {
    href: '/admin/awards/new',
    label: 'New award season',
    group: 'Actions',
    icon: 'how_to_vote',
    description: 'Start a new set of award categories.',
    keywords: 'create nominations voting',
  },
]

/** Accent- and case-insensitive form used on both sides of a comparison. */
export function normaliseSearchText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The full jump list. `sections` is injectable so the dashboard's flag/owner filtering can be
 * applied by the caller: search must not offer a tile that admin cannot see.
 */
export function buildAdminDestinations(sections = ADMIN_SECTIONS) {
  const destinations = []

  for (const section of sections) {
    destinations.push({
      id: `section:${section.path}`,
      href: section.path,
      label: section.label,
      group: section.category,
      icon: section.icon,
      description: section.description,
      keywords: SECTION_KEYWORDS[section.path] ?? '',
    })
  }

  for (const group of TAB_GROUPS) {
    const section = sections.find((entry) => entry.path === group.path)
    if (!section) continue // a flag or ownership hid the screen; its tabs go with it
    for (const tab of group.tabs) {
      destinations.push({
        id: `tab:${group.path}:${tab.id}`,
        href: `${group.path}?tab=${tab.id}`,
        label: `${group.label} → ${tab.label}`,
        group: section.category,
        icon: section.icon,
        description: tab.description,
        keywords: `${group.label} ${tab.label} ${group.keywords}`,
      })
    }
  }

  for (const extra of EXTRA_DESTINATIONS) destinations.push({ id: `extra:${extra.href}`, ...extra })

  return destinations
}

function scoreDestination(destination, words) {
  const label = normaliseSearchText(`${destination.label} ${destination.group}`)
  const haystack = normaliseSearchText(
    `${destination.label} ${destination.group} ${destination.description} ${destination.keywords}`,
  )
  let score = 0

  for (const word of words) {
    if (!haystack.includes(word)) return 0
    if (label.startsWith(word)) score += 6
    else if (label.split(' ').some((part) => part.startsWith(word))) score += 4
    else if (label.includes(word)) score += 2
    else score += 1
  }
  // A title that begins with what was typed should beat a longer label that merely contains it.
  score -= Math.min(label.length, 80) / 200
  return score
}

/** Ranked destinations for what the admin typed; an empty query lists nothing. */
export function searchDestinations(destinations, query, limit = 8) {
  const words = normaliseSearchText(query).split(' ').filter(Boolean)
  if (words.length === 0) return []
  return destinations
    .map((destination) => ({ destination, score: scoreDestination(destination, words) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.destination.label.localeCompare(b.destination.label))
    .slice(0, limit)
    .map((entry) => entry.destination)
}
