import { lazyRetry } from '../lib/lazyRetry'

const Outlines = lazyRetry(() => import('../pages/Outlines'))
const Curriculum = lazyRetry(() => import('../pages/Curriculum'))
const OutlineLevel = lazyRetry(() => import('../pages/outlines/OutlineLevel'))
const OutlineCourses = lazyRetry(() => import('../pages/outlines/OutlineCourses'))
const OutlineDetail = lazyRetry(() => import('../pages/outlines/OutlineDetail'))
const Timetable = lazyRetry(() => import('../pages/Timetable'))
const TimetableLevel = lazyRetry(() => import('../pages/timetable/TimetableLevel'))
const Cgpa = lazyRetry(() => import('../pages/Cgpa'))
const Resources = lazyRetry(() => import('../pages/Resources'))
const ResourceLevel = lazyRetry(() => import('../pages/resources/ResourceLevel'))
const ResourceList = lazyRetry(() => import('../pages/resources/ResourceList'))

// Rendered inside Layout.
export const academicRoutes = [
  { path: 'outlines', element: <Outlines /> },
  { path: 'curriculum', element: <Curriculum /> },
  { path: 'outlines/:level', element: <OutlineLevel /> },
  { path: 'outlines/:level/:semester', element: <OutlineCourses /> },
  { path: 'outlines/:level/:semester/:code', element: <OutlineDetail /> },
  { path: 'timetable', element: <Timetable /> },
  { path: 'timetable/:level', element: <TimetableLevel /> },
  { path: 'cgpa', element: <Cgpa /> },
  { path: 'resources', element: <Resources /> },
  { path: 'resources/:level', element: <ResourceLevel /> },
  { path: 'resources/:level/:semester', element: <ResourceList /> },
]
