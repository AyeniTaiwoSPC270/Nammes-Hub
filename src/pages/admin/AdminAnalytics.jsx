import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import StatCard from '../../components/admin/analytics/StatCard'
import {
  AwardChart,
  EmailReachChart,
  EngagementChart,
  SignupChart,
  TrafficChart,
} from '../../components/admin/analytics/AnalyticsCharts'
import {
  ActivityFeed,
  AttentionPanel,
  QuickActionsPanel,
  TopContentPanel,
} from '../../components/admin/analytics/AnalyticsPanels'
import FunnelCard from '../../components/admin/analytics/FunnelCard'
import RangeCalendar from '../../components/admin/analytics/RangeCalendar'
import Button from '../../components/ui/Button'
import ErrorState from '../../components/ui/ErrorState'
import { useAnalyticsQuery } from '../../data/analytics'
import { useOwnAdminRowQuery } from '../../data/admins'
import { useAuth } from '../../lib/AuthContext'
import {
  RANGE_OPTIONS,
  analyticsCsv,
  analyticsRangeFromSearch,
  csvFilename,
  emptyAnalytics,
  formatDay,
  hasTraffic,
  percentLabel,
  rangeFileLabel,
  searchForCustomRange,
  searchForRange,
  todayDayKey,
} from '../../lib/analytics'
import { downloadTextFile } from '../../lib/downloadFile'
import { downloadAnalyticsPdf } from '../../lib/analyticsPdf'
import { useToast } from '../../lib/ToastContext'

function RangePicker({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-md border border-hairline bg-surface-low p-1" role="group" aria-label="Time range">
      {RANGE_OPTIONS.map((option) => {
        const active = option.key === value
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.key)}
            aria-pressed={active}
            className={[
              'rounded-sm px-3 py-1.5 text-sm font-semibold transition-colors',
              active
                ? 'bg-green-900 text-white'
                : 'text-ink-muted hover:bg-surface hover:text-brand',
            ].join(' ')}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

function LoadingGrid() {
  return (
    <div className="mt-8 flex flex-col gap-5" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-lg border border-hairline bg-surface" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-lg border border-hairline bg-surface lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-lg border border-hairline bg-surface" />
        <div className="h-64 animate-pulse rounded-lg border border-hairline bg-surface" />
      </div>
    </div>
  )
}

function PdfMenu({ disabled, busy, onChoose }) {
  const [open, setOpen] = useState(false)

  function choose(layout) {
    setOpen(false)
    onChoose(layout)
  }

  return (
    <div className="relative">
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">download</span>
        PDF
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          {open ? 'expand_less' : 'expand_more'}
        </span>
      </Button>

      {open && (
        <>
          {/* Click anywhere else to dismiss. A menu that traps you in an admin tool is worse than one
              that closes by accident. */}
          <button
            type="button"
            aria-label="Close the PDF menu"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <ul
            role="menu"
            className="absolute right-0 z-20 mt-1 w-64 overflow-hidden rounded-md border border-hairline bg-surface p-1 shadow-md"
          >
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => choose('landscape')}
                className="flex w-full flex-col items-start rounded-sm px-3 py-2 text-left text-sm text-ink hover:bg-surface-low"
              >
                <span className="font-semibold">One-page summary</span>
                <span className="text-xs text-ink-muted">Landscape · headline numbers and charts</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => choose('portrait')}
                className="flex w-full flex-col items-start rounded-sm px-3 py-2 text-left text-sm text-ink hover:bg-surface-low"
              >
                <span className="font-semibold">Full report</span>
                <span className="text-xs text-ink-muted">Portrait · adds top content, queues and activity</span>
              </button>
            </li>
          </ul>
        </>
      )}
    </div>
  )
}

export default function AdminAnalytics() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [pdfBusy, setPdfBusy] = useState(false)
  const { user } = useAuth()
  const toast = useToast()
  // One object, not a day count: a preset carries ?range=30d and a custom window carries the two dates
  // it was built from, and both the query and the exports are keyed off whichever it is.
  const range = analyticsRangeFromSearch(searchParams.toString())
  const today = todayDayKey()
  const analyticsQuery = useAnalyticsQuery(range)
  const adminRowQuery = useOwnAdminRowQuery(user?.id)
  const isOwner = Boolean(adminRowQuery.data?.is_owner)
  const data = analyticsQuery.data ?? emptyAnalytics(range.days)

  function chooseRange(key) {
    setSearchParams(new URLSearchParams(searchForRange(searchParams.toString(), key)), { replace: true })
  }

  function chooseCustom(from, to) {
    const next = searchForCustomRange(searchParams.toString(), from, to)
    setSearchParams(new URLSearchParams(next), { replace: true })
  }

  function handleCsv() {
    downloadTextFile(csvFilename(rangeFileLabel(range)), analyticsCsv(data))
  }

  async function handlePdf(layout) {
    setPdfBusy(true)
    try {
      await downloadAnalyticsPdf(data, rangeFileLabel(range), layout)
    } catch {
      toast.error('The PDF could not be built. Try the CSV instead.')
    } finally {
      setPdfBusy(false)
    }
  }

  const traffic = data.traffic
  // The label comes from the payload, not the URL, so it says what was actually counted: the database
  // clamps a window that reaches into the future or past 730 days, and a custom one-day pick has no
  // "9 Oct – 9 Oct" to show.
  const rangeLabel =
    data.range.from && data.range.to
      ? data.range.from === data.range.to
        ? formatDay(data.range.from)
        : `${formatDay(data.range.from)} – ${formatDay(data.range.to)}`
      : range.days === 0
        ? 'All time'
        : `Last ${range.days} days`

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold text-ink-900">Analytics</h1>
          <p className="max-w-2xl text-ink-muted">
            Who visited, what they used and what needs attention. Traffic is counted from the day
            tracking was switched on — there is no history before that.
          </p>
        </header>
        <div className="flex flex-wrap items-center gap-2">
          <RangePicker value={range.key} onChange={chooseRange} />
          <RangeCalendar range={range} today={today} onSelect={chooseCustom} />
          <Button variant="secondary" size="sm" onClick={handleCsv} disabled={!analyticsQuery.data}>
            <span className="material-symbols-outlined text-base" aria-hidden="true">download</span>
            CSV
          </Button>
          <PdfMenu disabled={!analyticsQuery.data} busy={pdfBusy} onChoose={handlePdf} />
        </div>
      </div>

      <p className="mt-2 text-xs text-ink-muted">{rangeLabel}</p>

      {analyticsQuery.isError && !analyticsQuery.data ? (
        <div className="mt-8">
          <ErrorState message="Couldn't load analytics right now." onRetry={analyticsQuery.refetch} />
        </div>
      ) : analyticsQuery.isLoading ? (
        <LoadingGrid />
      ) : (
        <div className="mt-6 flex flex-col gap-5">
          {/* Its own seven-day window, deliberately not the picker's: the North Star is weekly. */}
          <FunnelCard />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Visitors (sessions)"
              value={data.kpis.visitors.current}
              previous={data.kpis.visitors.previous}
              icon="visibility"
              spark={traffic.map((row) => row.visitors)}
            />
            <StatCard
              label="Page views"
              value={data.kpis.views.current}
              previous={data.kpis.views.previous}
              icon="insights"
              spark={traffic.map((row) => row.views)}
            />
            <StatCard
              label="New members"
              value={data.kpis.signups.current}
              previous={data.kpis.signups.previous}
              icon="person"
              spark={data.signups.map((row) => row.count)}
            />
            <StatCard
              label="Quiz plays"
              value={data.kpis.quizPlays.current}
              previous={data.kpis.quizPlays.previous}
              icon="quiz"
              hint={`${data.kpis.quizPlays.players.toLocaleString()} players joined`}
              spark={data.engagement.map((row) => row.quiz)}
            />
            <StatCard
              label="CBT attempts"
              value={data.kpis.cbtAttempts.current}
              previous={data.kpis.cbtAttempts.previous}
              icon="assignment"
              hint={`Average score ${data.kpis.cbtAttempts.averageScore}%`}
              spark={data.engagement.map((row) => row.cbt)}
            />
            <StatCard
              label="Form responses"
              value={data.kpis.formResponses.current}
              previous={data.kpis.formResponses.previous}
              icon="checklist"
              spark={data.engagement.map((row) => row.forms)}
            />
            <StatCard
              label="Problem reports"
              value={data.kpis.reports.current}
              previous={data.kpis.reports.previous}
              icon="flag"
            />
            <StatCard
              label="Ratings"
              value={data.kpis.feedback.current}
              previous={data.kpis.feedback.previous}
              icon="star"
              hint={
                data.kpis.feedback.total > 0
                  ? `Average ${data.kpis.feedback.average.toFixed(1)}/5 across ${data.kpis.feedback.total.toLocaleString()} ratings`
                  : 'No ratings yet'
              }
            />
            <StatCard
              label="Email opt-in"
              value={data.kpis.optInRate.optedIn}
              icon="campaign"
              format={(n) => n.toLocaleString()}
              showDelta={false}
              hint={`${percentLabel(data.kpis.optInRate.current)} of ${data.kpis.optInRate.total.toLocaleString()} members can be emailed`}
            />
          </div>

          {!hasTraffic(data) && (
            <div className="flex items-start gap-3 rounded-lg border border-hairline bg-surface-low p-4 text-sm text-ink-muted">
              <span className="material-symbols-outlined text-base text-brand" aria-hidden="true">info</span>
              <p>
                No page views are recorded for this period yet. Views start counting from the moment the
                tracker ships, which means an empty traffic chart here is expected rather than broken.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <TrafficChart rows={traffic} />
            </div>
            <SignupChart rows={data.signups} />
            <EngagementChart rows={data.engagement} />
            <TopContentPanel rows={data.topContent} />
            <AwardChart rows={data.awards} />
            <EmailReachChart optedIn={data.email.optedIn} optedOut={data.email.optedOut} />
            <div className="flex flex-col gap-5">
              <AttentionPanel attention={data.attention} isOwner={isOwner} />
              <QuickActionsPanel />
            </div>
            <div className="lg:col-span-2">
              <ActivityFeed rows={data.activity} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
