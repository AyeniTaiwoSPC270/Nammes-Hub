import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { trackFunnel } from '../lib/funnelTracker'
import { useAuth } from '../lib/AuthContext'
import {
  fetchSemesters,
  addSemester,
  deleteSemester,
  addCourse,
  updateCourse,
  deleteCourse,
} from '../lib/cgpaApi'
import { cumulativeStats, findPriorAttempts, whatIfTarget } from '../lib/cgpa'
import { downloadCgpaReportPdf } from '../lib/cgpaPdf'
import { useOwnProfileQuery } from '../data/profiles'
import { usePageBanner } from '../data/pageBanners'
import TrendChart from '../components/cgpa/TrendChart'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Table from '../components/ui/Table'
import FormField from '../components/ui/FormField'
import Reveal from '../components/ui/Reveal'
import { SkeletonCard, SkeletonTable } from '../components/ui/Skeleton'

const LEVELS = ['100', '200', '300', '400', '500']
const SEMESTERS = [1, 2]
const GRADES = ['A', 'B', 'C', 'D', 'E', 'F']
const COURSE_TYPES = ['compulsory', 'elective']
const COURSE_TYPE_LABELS = { compulsory: 'Compulsory', elective: 'Elective' }
const CARD_STAGGER = 0.06
const MAX_STAGGER_DELAY = 0.3

export default function Cgpa() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const profileQuery = useOwnProfileQuery(user?.id)
  const banner = usePageBanner('cgpa')

  const [semesters, setSemesters] = useState([])
  const [loading, setLoading] = useState(true)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const [newLevel, setNewLevel] = useState(LEVELS[0])
  const [newSemesterNum, setNewSemesterNum] = useState(SEMESTERS[0])

  const [courseDrafts, setCourseDrafts] = useState({})
  const [editingCourse, setEditingCourse] = useState(null)

  const [targetCgpa, setTargetCgpa] = useState('')
  const [remainingUnits, setRemainingUnits] = useState('')

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }

    let cancelled = false

    fetchSemesters(user.id).then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        setFormError(error.message)
      } else {
        setSemesters(data)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [user])

  const stats = useMemo(() => cumulativeStats(semesters), [semesters])

  const existingKeys = useMemo(
    () => new Set(semesters.map((s) => `${s.level}-${s.semester}`)),
    [semesters]
  )

  const whatIfTracked = useRef(false)

  const whatIf = useMemo(() => {
    const target = Number(targetCgpa)
    const remaining = Number(remainingUnits)

    if (!targetCgpa || !remainingUnits || Number.isNaN(target) || Number.isNaN(remaining)) {
      return null
    }

    return whatIfTarget({
      currentUnits: stats.overallUnits,
      currentPoints: stats.overallPoints,
      targetCgpa: target,
      remainingUnits: remaining,
    })
  }, [targetCgpa, remainingUnits, stats.overallUnits, stats.overallPoints])

  // The calculator has no "calculate" button: it answers as you type. One event per visit, fired the
  // first time there is an answer, is what "used the calculator" means here.
  useEffect(() => {
    if (!whatIf || whatIfTracked.current) return
    whatIfTracked.current = true
    trackFunnel('cgpa_calculate')
  }, [whatIf])

  function draftFor(semesterId) {
    return courseDrafts[semesterId] || { code: '', title: '', units: '3', grade: 'A', courseType: 'compulsory' }
  }

  function setDraft(semesterId, patch) {
    setCourseDrafts((prev) => ({ ...prev, [semesterId]: { ...draftFor(semesterId), ...patch } }))
  }

  async function handleAddSemester(event) {
    event.preventDefault()
    setFormError('')

    if (existingKeys.has(`${newLevel}-${newSemesterNum}`)) {
      setFormError('That semester has already been added.')
      return
    }

    setSubmitting(true)
    const { data, error } = await addSemester({ userId: user.id, level: newLevel, semester: newSemesterNum })
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) => [...prev, { ...data, courses: [] }])
  }

  async function handleDeleteSemester(semesterId) {
    setFormError('')
    setSubmitting(true)
    const { error } = await deleteSemester(semesterId)
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) => prev.filter((s) => s.id !== semesterId))
  }

  async function handleAddCourse(semesterId, event) {
    event.preventDefault()
    setFormError('')

    const draft = draftFor(semesterId)
    const units = Number(draft.units)

    if (!draft.code.trim()) {
      setFormError('Enter a course code.')
      return
    }
    if (!Number.isInteger(units) || units < 1 || units > 6) {
      setFormError('Units must be a whole number between 1 and 6.')
      return
    }

    setSubmitting(true)
    const { data, error } = await addCourse({
      semesterId,
      code: draft.code.trim(),
      title: draft.title.trim(),
      units,
      grade: draft.grade,
      courseType: draft.courseType,
    })
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) =>
      prev.map((s) => (s.id === semesterId ? { ...s, courses: [...s.courses, data] } : s))
    )
    setCourseDrafts((prev) => ({
      ...prev,
      [semesterId]: { code: '', title: '', units: '3', grade: 'A', courseType: 'compulsory' },
    }))
  }

  async function handleToggleCgpaCount(courseId, countsTowardCgpa) {
    setFormError('')
    setSubmitting(true)
    const { error } = await updateCourse(courseId, { counts_toward_cgpa: countsTowardCgpa })
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) =>
      prev.map((s) => ({
        ...s,
        courses: s.courses.map((c) => (c.id === courseId ? { ...c, counts_toward_cgpa: countsTowardCgpa } : c)),
      }))
    )
  }

  function startEditCourse(course) {
    setFormError('')
    setEditingCourse({
      id: course.id,
      code: course.code,
      title: course.title || '',
      units: String(course.units),
      grade: course.grade,
      courseType: course.course_type || 'compulsory',
    })
  }

  function cancelEditCourse() {
    setEditingCourse(null)
  }

  function updateEditDraft(patch) {
    setEditingCourse((prev) => ({ ...prev, ...patch }))
  }

  async function handleSaveCourse(semesterId) {
    setFormError('')

    const units = Number(editingCourse.units)

    if (!editingCourse.code.trim()) {
      setFormError('Enter a course code.')
      return
    }
    if (!Number.isInteger(units) || units < 1 || units > 6) {
      setFormError('Units must be a whole number between 1 and 6.')
      return
    }

    setSubmitting(true)
    const { data, error } = await updateCourse(editingCourse.id, {
      code: editingCourse.code.trim(),
      title: editingCourse.title.trim() || null,
      units,
      grade: editingCourse.grade,
      course_type: editingCourse.courseType,
    })
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semesterId
          ? { ...s, courses: s.courses.map((c) => (c.id === data.id ? data : c)) }
          : s
      )
    )
    setEditingCourse(null)
  }

  async function handleDownloadReport() {
    setFormError('')
    setDownloading(true)
    try {
      await downloadCgpaReportPdf({ profile: profileQuery.data, semesters, stats })
    } catch (err) {
      setFormError(err.message || 'Could not generate the report. Try again.')
    } finally {
      setDownloading(false)
    }
  }

  async function handleDeleteCourse(semesterId, courseId) {
    setFormError('')
    setSubmitting(true)
    const { error } = await deleteCourse(courseId)
    setSubmitting(false)

    if (error) {
      setFormError(error.message)
      return
    }

    setSemesters((prev) =>
      prev.map((s) => (s.id === semesterId ? { ...s, courses: s.courses.filter((c) => c.id !== courseId) } : s))
    )
  }

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-6">
        <div className="text-xs font-semibold uppercase tracking-[.05em] text-orange-600">
          CGPA calculator
        </div>
        <h1 className="mt-1.5 text-3xl font-bold text-ink-900">Your academic record</h1>
        <div className="mt-6">
          <SkeletonCard />
        </div>
        <div className="mt-6">
          <SkeletonTable columns={6} rows={3} />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-6">
        <Reveal>
          <div className="text-xs font-semibold uppercase tracking-[.05em] text-orange-600">
            CGPA calculator
          </div>
          <h1 className="mt-1.5 text-3xl font-bold text-ink-900">Sign in to track your CGPA</h1>
          <p className="mt-2 max-w-2xl text-ink-muted">
            Your grades are saved to your account so they follow you across devices.
          </p>
          <Button variant="primary" className="mt-6" onClick={() => navigate('/login')}>
            Sign in
          </Button>
        </Reveal>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[880px] px-5 py-12 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[.05em] text-orange-600">
            CGPA calculator
          </div>
          <h1 className="mt-1.5 text-3xl font-bold text-ink-900">Your academic record</h1>
        </div>
        {stats.rows.length > 0 && (
          <Button variant="secondary" loading={downloading} onClick={handleDownloadReport}>
            Download report
          </Button>
        )}
      </div>

      {formError && (
        <p className="mt-4 rounded-sm bg-danger-bg px-3 py-2 text-sm text-danger">{formError}</p>
      )}

      <Reveal className="mt-6">
        <Card
          tone="green"
          backgroundImages={banner?.image_urls}
          backgroundTransition={banner?.transition}
          backgroundIntervalSeconds={banner?.interval_seconds}
          eyebrow="Cumulative GPA"
          title={stats.overallCGPA.toFixed(2)}
        >
          <Badge tone="new">{stats.classification}</Badge>
          <span className="ml-2 font-mono text-sm text-white/80">{stats.overallUnits} units completed</span>
        </Card>
      </Reveal>

      {stats.rows.length >= 2 && (
        <Reveal delay={0.06} className="mt-6">
          <TrendChart rows={stats.rows} />
        </Reveal>
      )}

      <div className="mt-8 flex flex-col gap-6">
        {stats.rows.length === 0 && (
          <p className="text-ink-muted">No semesters yet. Add your first one below.</p>
        )}

        {stats.rows.map((row, i) => {
          const semester = semesters.find((s) => s.id === row.semesterId)
          const draft = draftFor(semester.id)
          const matches = draft.code.trim() ? findPriorAttempts(draft.code, semesters, semester.id) : []

          return (
            <Reveal key={semester.id} delay={Math.min(i * CARD_STAGGER, MAX_STAGGER_DELAY)}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-xl">{row.label}</h2>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm text-ink-muted">GPA {row.gpa.toFixed(2)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={submitting}
                    onClick={() => handleDeleteSemester(semester.id)}
                  >
                    Remove semester
                  </Button>
                </div>
              </div>

              {semester.courses.length === 0 ? (
                <p className="text-sm text-ink-muted">No courses yet. Add one below.</p>
              ) : (
                <Table
                  columns={['Code', 'Title', 'Units', 'Grade', 'Type', 'Counts toward CGPA', '']}
                  rows={semester.courses.map((c) => {
                    const isEditing = editingCourse?.id === c.id

                    if (isEditing) {
                      return [
                        <input
                          className="w-24 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-brand"
                          value={editingCourse.code}
                          onChange={(e) => updateEditDraft({ code: e.target.value })}
                        />,
                        <input
                          className="w-32 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-brand"
                          value={editingCourse.title}
                          onChange={(e) => updateEditDraft({ title: e.target.value })}
                        />,
                        <input
                          type="number"
                          className="w-16 rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-brand"
                          value={editingCourse.units}
                          onChange={(e) => updateEditDraft({ units: e.target.value })}
                        />,
                        <select
                          className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-brand"
                          value={editingCourse.grade}
                          onChange={(e) => updateEditDraft({ grade: e.target.value })}
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>,
                        <select
                          className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-brand"
                          value={editingCourse.courseType}
                          onChange={(e) => updateEditDraft({ courseType: e.target.value })}
                        >
                          {COURSE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {COURSE_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>,
                        c.counts_toward_cgpa ? 'Yes' : 'No',
                        <div className="flex gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={submitting}
                            onClick={() => handleSaveCourse(semester.id)}
                          >
                            Save
                          </Button>
                          <Button variant="ghost" size="sm" disabled={submitting} onClick={cancelEditCourse}>
                            Cancel
                          </Button>
                        </div>,
                      ]
                    }

                    return [
                      c.code,
                      c.title || '',
                      c.units,
                      c.grade,
                      COURSE_TYPE_LABELS[c.course_type] || COURSE_TYPE_LABELS.compulsory,
                      c.counts_toward_cgpa ? 'Yes' : 'No',
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={submitting}
                          onClick={() => startEditCourse(c)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={submitting}
                          onClick={() => handleDeleteCourse(semester.id, c.id)}
                        >
                          Delete
                        </Button>
                      </div>,
                    ]
                  })}
                />
              )}

              {matches.length > 0 && (
                <div className="mt-3 rounded-sm bg-orange-100 p-3 text-sm text-ink dark:bg-brand-orange/15">
                  <p>You&rsquo;ve taken this course before:</p>
                  {matches.map((m) => {
                    const excluded = m.course.counts_toward_cgpa === false
                    return (
                      <div key={m.course.id} className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                        <span>
                          {m.label} &middot; grade {m.course.grade}
                          {excluded ? ' (excluded from CGPA)' : ''}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={submitting}
                          onClick={() => handleToggleCgpaCount(m.course.id, excluded)}
                        >
                          {excluded ? 'Include in CGPA' : 'Exclude that attempt from CGPA'}
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}

              <form
                onSubmit={(e) => handleAddCourse(semester.id, e)}
                className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-6 sm:items-end"
              >
                <FormField
                  label="Code"
                  value={draft.code}
                  onChange={(e) => setDraft(semester.id, { code: e.target.value })}
                  placeholder="MME 301"
                />
                <FormField
                  label="Title"
                  value={draft.title}
                  onChange={(e) => setDraft(semester.id, { title: e.target.value })}
                  placeholder="Optional"
                />
                <FormField
                  label="Units"
                  type="number"
                  value={draft.units}
                  onChange={(e) => setDraft(semester.id, { units: e.target.value })}
                />
                <FormField
                  label="Grade"
                  type="select"
                  options={GRADES}
                  value={draft.grade}
                  onChange={(e) => setDraft(semester.id, { grade: e.target.value })}
                />
                <FormField
                  label="Type"
                  type="select"
                  options={COURSE_TYPES}
                  value={draft.courseType}
                  onChange={(e) => setDraft(semester.id, { courseType: e.target.value })}
                />
                <Button variant="secondary" type="submit" loading={submitting}>
                  Add course
                </Button>
              </form>
            </Reveal>
          )
        })}
      </div>

      <Reveal className="mt-8">
        <form onSubmit={handleAddSemester} className="flex flex-wrap items-end gap-3">
          <FormField
            label="Level"
            type="select"
            options={LEVELS}
            value={newLevel}
            onChange={(e) => setNewLevel(e.target.value)}
          />
          <FormField
            label="Semester"
            type="select"
            options={SEMESTERS.map(String)}
            value={String(newSemesterNum)}
            onChange={(e) => setNewSemesterNum(Number(e.target.value))}
          />
          <Button variant="primary" type="submit" loading={submitting}>
            Add semester
          </Button>
        </form>
      </Reveal>

      <Reveal delay={0.06} className="mt-10 rounded-lg bg-orange-100 p-6 dark:bg-brand-orange/15">
        <h2 className="text-xl">What grade do I need?</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Enter a target CGPA and how many units you have left to find your required average grade point.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <FormField
            label="Target CGPA"
            type="number"
            value={targetCgpa}
            onChange={(e) => setTargetCgpa(e.target.value)}
            placeholder="4.50"
          />
          <FormField
            label="Remaining units"
            type="number"
            value={remainingUnits}
            onChange={(e) => setRemainingUnits(e.target.value)}
            placeholder="60"
          />
        </div>

        {whatIf && (
          <p className="mt-4 text-sm">
            {whatIf.error && <span className="text-danger">{whatIf.error}</span>}
            {!whatIf.error && whatIf.alreadyMet && (
              <span className="text-success">You&rsquo;ve already met that target.</span>
            )}
            {!whatIf.error && !whatIf.alreadyMet && !whatIf.achievable && (
              <span className="text-danger">
                Not achievable. Even straight A&rsquo;s on your remaining units won&rsquo;t reach that target.
              </span>
            )}
            {!whatIf.error && !whatIf.alreadyMet && whatIf.achievable && (
              <span>
                You need an average grade point of <strong>{whatIf.requiredAveragePoint.toFixed(2)}</strong> on
                your remaining units.
              </span>
            )}
          </p>
        )}
      </Reveal>
    </div>
  )
}
