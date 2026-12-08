// Deterministic staging fixture. Every row is upserted by a fixed id, so a
// second run is a no-op. Run with `npm run seed:staging`.
import { supabaseAdmin } from './supabaseAdminClient.mjs'

const OWNER_ID = '00000000-0000-4000-8000-000000000001'
const STUDENT_IDS = Array.from(
  { length: 18 },
  (_, i) => `00000000-0000-4000-8000-0000000001${String(i + 1).padStart(2, '0')}`,
)
const QUIZ_ID = '00000000-0000-4000-8000-00000000a001'
const COURSE_ID = '00000000-0000-4000-8000-00000000b001'
const EXAM_ID = '00000000-0000-4000-8000-00000000b002'
const EVENT_ID = 'staging-welcome'
const FORM_ID = '00000000-0000-4000-8000-00000000c001'
const RESPONSE_IDS = [
  '00000000-0000-4000-8000-00000000c101',
  '00000000-0000-4000-8000-00000000c102',
]

const PASSWORD = 'staging-fixture-password-1'

async function ensureUser(id, email, metadata) {
  const { error } = await supabaseAdmin.auth.admin.createUser({
    id,
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: metadata,
  })
  if (!error) return id
  // A second run hits "already registered"; reuse the row it created.
  if (error.message?.toLowerCase().includes('already')) {
    const { data, error: listError } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 })
    if (listError) throw listError
    const found = data.users.find((u) => u.email === email)
    if (found) return found.id
  }
  throw new Error(`${email}: ${error.message}`)
}

async function upsert(table, rows, onConflict = 'id') {
  const { error } = await supabaseAdmin.from(table).upsert(rows, { onConflict })
  if (error) throw new Error(`${table}: ${error.message}`)
  return rows.length
}

let written = 0
const note = (label, n) => {
  written += n
  console.log(`${label}: ${n}`)
}

// The signup trigger copies student_id off the metadata into profiles, so the
// fixture has to supply it here as well as in the upsert below.
const matric = (n) => `240406${String(n).padStart(3, '0')}`
const ownerId = await ensureUser(OWNER_ID, 'owner@staging.nammes.test', {
  full_name: 'Staging Owner',
  student_id: matric(0),
})
const studentIds = []
for (const [i, id] of STUDENT_IDS.entries()) {
  studentIds.push(
    await ensureUser(id, `student${i + 1}@staging.nammes.test`, {
      full_name: `Staging Student ${i + 1}`,
      student_id: matric(i + 1),
    }),
  )
}

note(
  'profiles',
  await upsert(
    'profiles',
    [
      { user_id: ownerId, student_id: matric(0), full_name: 'Staging Owner', entry_year: 2023 },
      ...studentIds.map((user_id, i) => ({
        user_id,
        student_id: matric(i + 1),
        full_name: `Staging Student ${i + 1}`,
        entry_year: 2024,
      })),
    ],
    'user_id',
  ),
)
note('admins', await upsert('admins', [{ user_id: ownerId, is_owner: true }], 'user_id'))

const questions = Array.from({ length: 20 }, (_, i) => ({
  id: `00000000-0000-4000-8000-00000000a1${String(i + 1).padStart(2, '0')}`,
  quiz_id: QUIZ_ID,
  position: i,
  text: `Staging question ${i + 1}?`,
  options: ['Correct', 'Wrong A', 'Wrong B', 'Wrong C'],
  correct_index: 0,
  type: 'multiple',
}))
note('quizzes', await upsert('quizzes', [{ id: QUIZ_ID, title: 'Staging Quiz', created_by: ownerId }]))
note('quiz_questions', await upsert('quiz_questions', questions))

note('cbt_courses', await upsert('cbt_courses', [{ id: COURSE_ID, level: '300', code: 'STG301', title: 'Staging Course' }]))
note(
  'cbt_exams',
  await upsert('cbt_exams', [
    { id: EXAM_ID, course_id: COURSE_ID, quiz_id: QUIZ_ID, title: 'Staging Exam', code: 'STG001', published: true },
  ]),
)

note(
  'events',
  await upsert('events', [
    {
      id: EVENT_ID,
      title: 'Staging Welcome Event',
      date: '2026-01-15',
      kind: 'event',
      description: 'Fixture event, safe to delete.',
      starts_at: '2026-01-15T17:00:00Z',
      ends_at: '2026-01-15T20:00:00Z',
    },
  ]),
)

note(
  'forms',
  await upsert('forms', [
    {
      id: FORM_ID,
      title: 'Staging Feedback Form',
      description: 'Fixture form, safe to delete.',
      created_by: ownerId,
      category: 'survey',
      is_accepting_responses: true,
    },
  ]),
)
note(
  'form_questions',
  await upsert('form_questions', [
    { id: '00000000-0000-4000-8000-00000000c011', form_id: FORM_ID, position: 0, type: 'short_text', label: 'Name?', required: true },
    { id: '00000000-0000-4000-8000-00000000c012', form_id: FORM_ID, position: 1, type: 'paragraph', label: 'Feedback?', required: false },
  ]),
)
note(
  'form_responses',
  await upsert('form_responses', [
    {
      id: RESPONSE_IDS[0],
      form_id: FORM_ID,
      respondent_id: studentIds[0],
      answers: [{ question_id: '00000000-0000-4000-8000-00000000c011', value: 'Student 1' }],
    },
    {
      id: RESPONSE_IDS[1],
      form_id: FORM_ID,
      respondent_id: studentIds[1],
      answers: [{ question_id: '00000000-0000-4000-8000-00000000c011', value: 'Student 2' }],
    },
  ]),
)

// page_views has an identity id and no natural key, so the marker column keeps
// the seeded rows identifiable and the re-run idempotent.
const VIEW_MARKER = 'staging-seed'
await supabaseAdmin.from('page_views').delete().eq('referrer_host', VIEW_MARKER)
const { data: views, error: viewsError } = await supabaseAdmin
  .from('page_views')
  .insert(
    ['/', '/outlines', '/events', '/news', '/calendar'].map((path, i) => ({
      path,
      visitor: `00000000-0000-4000-8000-00000000d10${i}`,
      viewer: 'anon',
      referrer_host: VIEW_MARKER,
    })),
  )
  .select('id')
if (viewsError) throw new Error(`page_views: ${viewsError.message}`)
note('page_views', views.length)

console.log(`seed complete: ${written} rows upserted`)
