import { useState } from 'react'
import { useNavigate, useParams, Navigate } from 'react-router-dom'
import Breadcrumbs from '../../../components/Breadcrumbs'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import Reveal from '../../../components/ui/Reveal'
import { SkeletonTable } from '../../../components/ui/Skeleton'
import { LEVELS, SEMESTER_LABELS, useOutlinesQuery, getCourses, filterCourses } from '../../../data/outlines'
import { downloadCourseOutlinesPdf } from '../../../lib/outlinePdf'

export default function OutlineCourses() {
  const { level, semester } = useParams()
  const navigate = useNavigate()
  const { data, isLoading, isError, refetch } = useOutlinesQuery()
  const [query, setQuery] = useState('')

  if (!LEVELS.includes(level) || !SEMESTER_LABELS[semester]) return <Navigate to="/outlines" replace />

  const allCourses = getCourses(data ?? [], level, semester)
  const courses = filterCourses(allCourses, query)
  const slug = (code) => code.replace(/\s+/g, '').toLowerCase()

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
      <Breadcrumbs
        items={[
          { label: 'Outlines', to: '/outlines' },
          { label: `${level} Level`, to: `/outlines/${level}` },
          { label: SEMESTER_LABELS[semester] },
        ]}
      />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-ink-900 mt-2">
            {level} Level &middot; {SEMESTER_LABELS[semester]}
          </h1>
          <p className="mt-2 max-w-2xl text-ink-muted">Select a course to view its detailed outline.</p>
        </div>
        {allCourses.length > 0 && (
          <Button
            variant="accent"
            size="sm"
            onClick={() => downloadCourseOutlinesPdf({ level, semester, courses: allCourses })}
          >
            <span className="material-symbols-outlined text-base">download</span>
            Download all as PDF
          </Button>
        )}
      </div>

      {!isLoading && !isError && allCourses.length > 0 && (
        <div className="relative mt-6 max-w-sm">
          <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-ink-muted">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by course code or title"
            className="w-full rounded-md border border-hairline bg-surface py-2.5 pl-10 pr-3 text-sm text-ink transition-colors focus:border-brand focus:outline-none"
          />
        </div>
      )}

      <div className="mt-6">
        {isError && !data ? (
          <ErrorState message="Couldn't load courses right now." onRetry={refetch} />
        ) : isLoading ? (
          <SkeletonTable columns={5} rows={5} />
        ) : courses.length > 0 ? (
          <Reveal className="overflow-hidden rounded-lg border border-hairline bg-surface shadow-md">
            <div className="flex items-center justify-between border-b border-hairline bg-surface-low p-4">
              <h3 className="text-lg font-bold text-ink-900">
                {level} Level &middot; {SEMESTER_LABELS[semester]} Courses
              </h3>
            </div>
            <div className="nm-table-wrap">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-hairline bg-surface-low">
                    <th className="border-r border-hairline p-4 text-xs font-bold uppercase tracking-[.05em] text-ink">
                      Course Code
                    </th>
                    <th className="border-r border-hairline p-4 text-xs font-bold uppercase tracking-[.05em] text-ink">
                      Course Title
                    </th>
                    <th className="border-r border-hairline p-4 text-xs font-bold uppercase tracking-[.05em] text-ink">
                      Units
                    </th>
                    <th className="border-r border-hairline p-4 text-xs font-bold uppercase tracking-[.05em] text-ink">
                      Status
                    </th>
                    <th className="p-4 text-xs font-bold uppercase tracking-[.05em] text-ink">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((c, i) => (
                    <tr
                      key={c.code}
                      className={[
                        'transition-colors hover:bg-surface-low',
                        i < courses.length - 1 ? 'border-b border-hairline' : '',
                      ].join(' ')}
                    >
                      <td className="border-r border-hairline p-4 font-semibold text-ink-900">{c.code}</td>
                      <td className="border-r border-hairline p-4 text-ink-muted">{c.title}</td>
                      <td className="border-r border-hairline p-4 text-ink">{c.units}</td>
                      <td className="border-r border-hairline p-4">
                        {c.status ? (
                          <span
                            title={c.status === 'C' ? 'Compulsory' : 'Elective'}
                            className={[
                              'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                              c.status === 'C' ? 'bg-green-900 text-white' : 'bg-orange-100 text-orange-600',
                            ].join(' ')}
                          >
                            {c.status}
                          </span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/outlines/${level}/${semester}/${slug(c.code)}`)}
                          className="inline-flex items-center gap-1 text-sm font-bold text-orange-600 hover:underline"
                        >
                          View outline <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-hairline bg-surface-low px-4 py-3 text-xs text-ink-muted">
              <strong className="text-ink">C</strong> = Compulsory &middot; <strong className="text-ink">E</strong> = Elective
            </div>
          </Reveal>
        ) : allCourses.length > 0 ? (
          <EmptyState
            icon="search_off"
            title="No matching courses"
            description={`No course code or title matches "${query}".`}
            action={{ label: 'Clear search', onClick: () => setQuery('') }}
          />
        ) : (
          <EmptyState
            icon="menu_book"
            title="No courses published yet"
            description="Outlines for this level and semester haven't been added yet. Check back soon."
          />
        )}
      </div>
    </div>
  )
}
