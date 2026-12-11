import { useEffect, useState } from 'react'
import { useParams, Navigate, useNavigate, useLocation, Link } from 'react-router-dom'
import Breadcrumbs from '../../../components/Breadcrumbs'
import Button from '../../../components/ui/Button'
import Card from '../../../components/ui/Card'
import ErrorState from '../../../components/ui/ErrorState'
import Reveal from '../../../components/ui/Reveal'
import ReportProblem from '../../../components/ReportProblem'
import { SkeletonText } from '../../../components/ui/Skeleton'
import { LEVELS, SEMESTER_LABELS, useOutlinesQuery, getCourse } from '../../../data/outlines'
import { useApprovedSubmissionsQuery, groupSubmissionsByType } from '../../../data/outlineSubmissions'
import { useAuth } from '../../../lib/AuthContext'
import ContributeForm from '../components/ContributeForm'
import RecommendedTextItem from '../components/RecommendedTextItem'
import { downloadCourseOutlinePdf } from '../../../lib/outlinePdf'
import { linkifyText } from '../../../lib/linkify'
import { trackFunnel } from '../../../lib/funnelTracker'

export default function OutlineDetail() {
  const { level, semester, code } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const [contributing, setContributing] = useState(false)
  const { data, isLoading, isError, refetch } = useOutlinesQuery()
  const course = getCourse(data ?? [], level, semester, code)
  const submissionsQuery = useApprovedSubmissionsQuery(course?.id)
  const groups = groupSubmissionsByType(submissionsQuery.data ?? [])

  // Keyed on the course, not on mount: the outline pages share one component, so navigating from
  // CSC301 to CSC302 must count as a second open. Only a course that resolved counts -- a 404 is not
  // an outline anybody read.
  useEffect(() => {
    if (course?.code) trackFunnel('outlines_open', { page: location.pathname })
  }, [course?.code, location.pathname])

  if (!LEVELS.includes(level) || !SEMESTER_LABELS[semester]) return <Navigate to="/outlines" replace />

  if (isError && !data) {
    return (
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <ErrorState message="Couldn't load this outline right now." onRetry={refetch} />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <div className="h-4 w-48 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-4 h-3 w-32 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-2 h-8 w-2/3 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-3 h-4 w-56 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-6">
          <SkeletonText lines={3} />
        </div>
        <div className="mt-6 rounded-lg border border-hairline bg-surface p-6 shadow-md">
          <div className="h-3 w-32 animate-pulse rounded-sm bg-hairline" />
          <div className="mt-4">
            <SkeletonText lines={4} />
          </div>
        </div>
      </div>
    )
  }

  if (!course) return <Navigate to={`/outlines/${level}/${semester}`} replace />

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
      <Breadcrumbs
        items={[
          { label: 'Outlines', to: '/outlines' },
          { label: `${level} Level`, to: `/outlines/${level}` },
          { label: SEMESTER_LABELS[semester], to: `/outlines/${level}/${semester}` },
          { label: course.code },
        ]}
      />

      <Reveal>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[.05em] text-orange-500">
              {course.code} &middot; {course.units} unit{course.units === 1 ? '' : 's'}
              {course.status && <> &middot; {course.status === 'C' ? 'Compulsory' : 'Elective'}</>}
            </div>
            <h1 className="mt-1.5 text-3xl font-bold text-ink-900">{course.title}</h1>
            <div className="mt-2 text-sm text-ink-muted">
              Lecturer: {course.lecturer ?? '—'} &middot; Updated {course.updated}
            </div>
          </div>
          <Button variant="accent" size="sm" onClick={() => downloadCourseOutlinePdf(course)}>
            <span className="material-symbols-outlined text-base">download</span>
            Download PDF
          </Button>
        </div>

        {course.description && (
          <p className="mt-6 max-w-2xl leading-relaxed text-ink">{linkifyText(course.description)}</p>
        )}
      </Reveal>

      <Reveal delay={0.06}>
        <Card className="mt-6" eyebrow="Topics covered" padded clampBody={false}>
          <ul className="list-disc space-y-1.5 pl-5">
            {course.topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        </Card>
      </Reveal>

      {course.texts?.length > 0 && (
        <Reveal delay={0.12}>
          <Card className="mt-6" eyebrow="Recommended texts" padded clampBody={false}>
            <ul className="list-disc space-y-1.5 pl-5">
              {course.texts.map((text) => (
                <li key={text}>
                  <RecommendedTextItem text={text} />
                </li>
              ))}
            </ul>
          </Card>
        </Reveal>
      )}

      {(course.past_questions_link || course.lecturer_notes_link) && (
        <Reveal delay={0.18}>
          <Card className="mt-6" eyebrow="Downloads" padded>
            <div className="flex flex-wrap gap-4">
              {course.past_questions_link && (
                <a
                  href={course.past_questions_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-bold text-orange-600 hover:underline"
                >
                  {course.past_questions_name || 'Past exam questions'}{' '}
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </a>
              )}
              {course.lecturer_notes_link && (
                <a
                  href={course.lecturer_notes_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-bold text-orange-600 hover:underline"
                >
                  {course.lecturer_notes_name || 'Lecturer notes'}{' '}
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </a>
              )}
            </div>
          </Card>
        </Reveal>
      )}

      <Reveal delay={0.24}>
        <Card className="mt-6" eyebrow="Community contributions" padded>
          <div className="flex flex-col gap-4">
            {!user ? (
              <p className="text-sm text-ink-muted">
                <Link
                  to="/login"
                  className="font-semibold text-brand no-underline hover:text-orange-500 hover:underline"
                >
                  Sign in
                </Link>{' '}
                to contribute a past question, notes, or other material for this course.
              </p>
            ) : contributing ? (
              <ContributeForm outlineId={course.id} onSubmitted={() => setContributing(false)} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-muted">
                  Have a past question or notes for this course? Share it with other students.
                </p>
                <Button variant="secondary" size="sm" onClick={() => setContributing(true)}>
                  Contribute
                </Button>
              </div>
            )}

            {groups.length === 0 ? (
              <p className="text-sm text-ink-muted">No contributions yet — be the first to add one.</p>
            ) : (
              <div className="flex flex-col gap-4">
                {groups.map((group) => (
                  <div key={group.type}>
                    <div className="text-xs font-semibold uppercase tracking-[.05em] text-orange-600">
                      {group.type}
                    </div>
                    <ul className="mt-1.5 space-y-1.5">
                      {group.items.map((item) => (
                        <li key={item.id}>
                          <a
                            href={item.file_url || item.external_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
                          >
                            {item.title}
                            {item.session ? ` (${item.session})` : ''}
                            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </Reveal>

      <div className="mt-8">
        <Button variant="ghost" onClick={() => navigate(`/outlines/${level}/${semester}`)}>
          Back to course list
        </Button>
      </div>

      <div className="mt-4">
        <ReportProblem title={course.title} />
      </div>
    </div>
  )
}
