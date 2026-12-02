import { Link } from 'react-router-dom'
import { usePendingSubmissionsCountQuery } from '../data/outlineSubmissions'
import { useOwnAdminRowQuery } from '../data/admins'
import { useAuth } from '../lib/AuthContext'
import { useHolidayFlag } from '../data/holidays'
import { useAnalyticsFlag } from '../data/analytics'
import Badge from '../components/ui/Badge'
import AdminNotificationBell from '../components/admin/AdminNotificationBell'

export const ADMIN_SECTIONS = [
  {
    path: '/admin/analytics',
    label: 'Analytics',
    icon: 'insights',
    category: 'Insights',
    description: 'Traffic, signups, engagement and what needs attention right now.',
    flag: 'analytics',
  },
  {
    path: '/admin/home',
    label: 'Home Page',
    icon: 'home',
    category: 'Content',
    description: 'Edit the hero banner and the president’s welcome message.',
  },
  {
    path: '/admin/links',
    label: 'Site Links',
    icon: 'link',
    category: 'Content',
    description: 'Edit the Substack newsletter link and social media links shown in the footer.',
  },
  {
    path: '/admin/banners',
    label: 'Page Banners',
    icon: 'panorama',
    category: 'Content',
    description: 'Edit the title, subtitle, and image shown at the top of each page.',
  },
  {
    path: '/admin/handbook',
    label: 'Handbook',
    icon: 'menu_book',
    category: 'Content',
    description: 'Edit the text of the downloadable handbook and rebuild its PDF.',
  },
  {
    path: '/admin/news',
    label: 'News',
    icon: 'article',
    category: 'Content',
    description: 'Publish articles and updates for the hub.',
  },
  {
    path: '/admin/events',
    label: 'Events',
    icon: 'event',
    category: 'Logistics',
    description: 'Schedule and update upcoming events.',
  },
  // One tile, not four. The four calendar screens were separate routes and are now tabs on one
  // page (/admin/calendar?tab=dates|paste|design|session), so four tiles pointing at one place would
  // read as four features. Every screen is still visible to every admin: creating and editing
  // entries go through the owner's review queue (academicCalendarConfig.js reviewGated), and a read
  // of the public page is a read of a public table. The screens that write calendar_settings or
  // delete a date are owner-only at the database, not hidden here -- a non-owner who tries gets the
  // same "no changes were saved" message they get everywhere else, rather than a screen that
  // silently does nothing.
  {
    path: '/admin/calendar',
    label: 'Calendar',
    icon: 'calendar_month',
    category: 'Academics',
    description: 'Manage the academic calendar: dates, paste import, page design and session.',
  },
  // Not flag-gated: the `hod_games` switch hides the public page, and setup has to be reachable
  // before that switch is flipped. One tile, seven tabs.
  {
    path: '/admin/hod-games',
    label: 'HOD Games',
    icon: 'trophy',
    category: 'Engagement',
    description: 'Run the inter-level sports games: sports, squads, fixtures, the phone desk, fans and sponsors.',
  },
  {
    path: '/admin/merch',
    label: 'Merch',
    icon: 'storefront',
    category: 'Logistics',
    // Not flag-gated, like HOD Games: the public switch hides /merch, and a drop has to be built
    // and inspected before that switch is turned on. The flag stops the storefront, not the exco.
    description: 'Run a merch drop: items, payments, receipts, pickup and exports.',
  },
  {
    path: '/admin/resources',
    label: 'Resources',
    icon: 'folder_open',
    category: 'Library',
    description: 'Upload and organize academic resources.',
  },
  {
    path: '/admin/opportunities',
    label: 'Opportunities',
    icon: 'work',
    category: 'Careers',
    description: 'Share scholarships and internships.',
  },
  {
    path: '/admin/excos',
    label: 'Excos',
    icon: 'groups',
    category: 'Directory',
    description: 'Manage the executive team directory.',
  },
  {
    path: '/admin/users',
    label: 'Users',
    icon: 'group',
    category: 'Directory',
    description: 'View every account and manage admin access.',
  },
  {
    path: '/admin/security',
    label: 'Security',
    icon: 'shield_lock',
    category: 'Directory',
    description: 'Turn on two-factor login for your admin account.',
  },
  {
    path: '/admin/system',
    label: 'System',
    icon: 'monitor_heart',
    category: 'Directory',
    description: 'Admin activity, server errors and app errors (owner only).',
  },
  {
    path: '/admin/messages',
    label: 'Messages',
    icon: 'mail',
    category: 'Engagement',
    description: 'Read messages sent through the contact form.',
  },
  {
    path: '/admin/outlines',
    label: 'Outlines',
    icon: 'menu_book',
    category: 'Academics',
    description: 'Maintain course outlines by level and semester.',
  },
  {
    path: '/admin/submissions',
    label: 'Submissions',
    icon: 'fact_check',
    category: 'Academics',
    description: 'Review and approve student-contributed course materials.',
  },
  {
    path: '/admin/timetables',
    label: 'Timetable',
    icon: 'calendar_month',
    category: 'Academics',
    description: 'Manage class and exam timetables by level.',
  },
  {
    path: '/admin/forms',
    label: 'Forms',
    icon: 'checklist',
    category: 'Engagement',
    description: 'Build forms and review responses — RSVPs, surveys, applications.',
  },
  {
    path: '/admin/awards',
    label: 'Awards',
    icon: 'how_to_vote',
    category: 'Engagement',
    description: 'Run nominate, curate, vote, and reveal for department awards.',
  },
  {
    path: '/admin/quizzes',
    label: 'Live Quiz',
    icon: 'quiz',
    category: 'Engagement',
    description: 'Build a Kahoot-style quiz and host it live at an event.',
  },
  {
    path: '/admin/cbt',
    label: 'CBT Exams',
    icon: 'assignment',
    category: 'Engagement',
    description: 'Upload course question banks for timed CBT practice, and see how students do.',
  },
  {
    path: '/admin/broadcasts',
    label: 'Broadcasts',
    icon: 'campaign',
    category: 'Engagement',
    description: 'Send an announcement email to every opted-in user.',
  },
  {
    path: '/admin/email-templates',
    label: 'Email Templates',
    icon: 'code',
    category: 'Engagement',
    description: 'Edit the raw HTML behind each broadcast email template.',
  },
  {
    path: '/admin/reviews',
    label: 'Reviews',
    icon: 'fact_check',
    category: 'Governance',
    description: 'Approve or reject pending News, Events, and Awards edits.',
    ownerOnly: true,
  },
  // Owner-only like the calendar's design side: a holiday theme repaints the whole site for every
  // visitor, and it also decides what every quiz host sees offered in the studio's saved looks.
  // Flag-gated too — the `holidays` kill switch hides the tile along with everything else, one row
  // flipping the whole feature off without a deploy.
  {
    path: '/admin/holidays',
    label: 'Holiday Themes',
    icon: 'palette',
    category: 'Content',
    description: 'Dress the site for a season — palette, greeting, snow — with a matching quiz look.',
    ownerOnly: true,
    flag: 'holidays',
  },
]

export default function Admin() {
  const { user } = useAuth()
  const pendingCountQuery = usePendingSubmissionsCountQuery()
  const pendingCount = pendingCountQuery.data ?? 0
  const adminRowQuery = useOwnAdminRowQuery(user?.id)
  const isOwner = Boolean(adminRowQuery.data?.is_owner)
  // The holidays kill switch fails open (useHolidayFlag), so the tile is there until the flag row
  // actually says otherwise — the same posture the calendar nav item takes.
  const holidaysEnabled = useHolidayFlag()
  // A kill switch hides the tile; it does not make the screen unreachable. The RPC behind it is
  // admin-gated either way, and the switch's real job -- stopping collection -- happens inside
  // record_page_view, which is where an unconditional beacon is turned off.
  const analyticsEnabled = useAnalyticsFlag()
  const flags = { holidays: holidaysEnabled, analytics: analyticsEnabled }
  const visibleSections = ADMIN_SECTIONS.filter(
    (s) => (!s.ownerOnly || isOwner) && (!s.flag || flags[s.flag] !== false),
  )

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold text-ink-900">Admin Dashboard</h1>
          <p className="max-w-2xl text-ink-muted">
            Exco-only workspace for managing news, events, resources, opportunities, excos, outlines,
            timetables, and student submissions.
          </p>
        </header>
        <AdminNotificationBell />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleSections.map((s) => (
          <Link
            key={s.path}
            to={s.path}
            className="group flex flex-col gap-3 rounded-lg border border-hairline bg-surface p-6 shadow-md no-underline transition-shadow hover:shadow-lg"
          >
            <div className="flex w-full items-start justify-between">
              <span className="text-xs font-semibold uppercase tracking-[.05em] text-orange-600">{s.category}</span>
              <span className="material-symbols-outlined text-hairline transition-colors group-hover:text-brand">
                {s.icon}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="flex items-center gap-2 text-xl font-bold text-ink-900">
                Manage {s.label}
                {s.path === '/admin/submissions' && pendingCount > 0 && (
                  <Badge tone="restricted">{pendingCount} pending</Badge>
                )}
              </h2>
              <p className="text-sm text-ink-muted">{s.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
