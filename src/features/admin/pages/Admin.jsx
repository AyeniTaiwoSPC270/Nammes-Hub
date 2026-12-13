import { Link } from 'react-router-dom'
import { usePendingSubmissionsCountQuery } from '../../../data/outlineSubmissions'
import { useOwnAdminRowQuery } from '../../../data/admins'
import { useAuth } from '../../../lib/AuthContext'
import { useHolidayFlag } from '../../../data/holidays'
import { useAnalyticsFlag } from '../../../data/analytics'
import Badge from '../../../components/ui/Badge'
import AdminNotificationBell from '../components/AdminNotificationBell'
import AdminSearch from '../components/AdminSearch'
import AdminOrientationCard from '../components/AdminOrientationCard'
import { visibleAdminSections } from '../lib/adminSections'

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
  const visibleSections = visibleAdminSections({ isOwner, flags })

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
        <div className="flex items-center gap-2">
          <AdminSearch />
          <AdminNotificationBell />
        </div>
      </div>

      <AdminOrientationCard isOwner={isOwner} />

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
