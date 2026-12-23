// Validation shared by the browser and the server for Spotlight and Blog. Pure: no window, no Supabase, no Node.
// The database repeats the important limits as check constraints; these exist so a form can say what is wrong.

export const SPOTLIGHT_KINDS = [
  { value: 'student', label: 'Student' },
  { value: 'alumni', label: 'Alumni' },
  { value: 'staff', label: 'Lecturer or staff' },
  { value: 'team', label: 'Student team' },
]

export const POST_STATUSES = ['draft', 'submitted', 'published', 'rejected', 'archived']

export const LINK_TYPES = [
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'x', label: 'X' },
  { key: 'website', label: 'Website or portfolio' },
]

export const LIMITS = {
  name: 100,
  headline: 160,
  pageTitle: 80,
  level: 40,
  bio: 600,
  story: 20000,
  title: 160,
  summary: 300,
  body: 40000,
  achievements: 12,
  achievement: 160,
  qa: 10,
  question: 160,
  answer: 1500,
  tags: 5,
  tag: 30,
  comment: 500,
  message: 4000,
}

const text = (value, max) => String(value ?? '').trim().slice(0, max)

export function slugify(value) {
  const slug = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
  return slug || 'story'
}

/** `taken` is the slugs already in use; the first free "name", "name-2", "name-3" wins. */
export function uniqueSlug(value, taken = []) {
  const base = slugify(value)
  const used = new Set(taken)
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

/** Only https links survive, so a stored value can never be a `javascript:` URL. */
export function cleanLinks(input) {
  const links = {}
  for (const { key } of LINK_TYPES) {
    const value = text(input?.[key], 300)
    if (/^https:\/\/[^\s"'<>]+$/i.test(value)) links[key] = value
  }
  return links
}

export function cleanAchievements(input) {
  const list = Array.isArray(input) ? input : String(input ?? '').split('\n')
  return list
    .map((item) => text(item, LIMITS.achievement))
    .filter(Boolean)
    .slice(0, LIMITS.achievements)
}

export function cleanQa(input) {
  return (Array.isArray(input) ? input : [])
    .map((row) => ({ q: text(row?.q, LIMITS.question), a: text(row?.a, LIMITS.answer) }))
    .filter((row) => row.q && row.a)
    .slice(0, LIMITS.qa)
}

export function cleanTags(input) {
  const list = Array.isArray(input) ? input : String(input ?? '').split(',')
  return [...new Set(list.map((tag) => text(tag, LIMITS.tag).toLowerCase()).filter(Boolean))].slice(0, LIMITS.tags)
}

const isKind = (value) => SPOTLIGHT_KINDS.some((kind) => kind.value === value)

export function sanitizeSpotlight(form) {
  return {
    kind: isKind(form?.kind) ? form.kind : 'student',
    name: text(form?.name, LIMITS.name),
    headline: text(form?.headline, LIMITS.headline),
    page_title: text(form?.page_title, LIMITS.pageTitle),
    level_or_year: text(form?.level_or_year, LIMITS.level),
    photo_url: text(form?.photo_url, 600),
    bio: text(form?.bio, LIMITS.bio),
    story: text(form?.story, LIMITS.story),
    qa: cleanQa(form?.qa),
    achievements: cleanAchievements(form?.achievements),
    links: cleanLinks(form?.links),
  }
}

export function sanitizePost(form) {
  return {
    title: text(form?.title, LIMITS.title),
    summary: text(form?.summary, LIMITS.summary),
    cover_url: text(form?.cover_url, 600),
    body: text(form?.body, LIMITS.body),
    tags: cleanTags(form?.tags),
  }
}

/** The first thing stopping a spotlight from being published, or '' when it is ready. */
export function spotlightProblem(row) {
  if (!row.name) return 'Add a name.'
  if (!row.headline) return 'Add a headline.'
  if (!row.bio && !row.story) return 'Add a bio or a story.'
  return ''
}

export function postProblem(row) {
  if (!row.title) return 'Add a title.'
  if (!row.body) return 'Write something in the body.'
  return ''
}

/** A nomination or self-submission as sent by a signed-in visitor. */
export function sanitizeSubmission(form) {
  return {
    type: form?.type === 'self' ? 'self' : 'nomination',
    kind: isKind(form?.kind) ? form.kind : 'student',
    name: text(form?.name, LIMITS.name),
    headline: text(form?.headline, LIMITS.headline),
    level_or_year: text(form?.level_or_year, LIMITS.level),
    message: text(form?.message, LIMITS.message),
    photo_url: text(form?.photo_url, 600),
    links: cleanLinks(form?.links),
  }
}

export function submissionProblem(row) {
  if (!row.name) return 'Add a name.'
  if (row.message.length < 30) return 'Tell us a little more (at least 30 characters).'
  return ''
}

/** A draft spotlight built from an accepted submission. */
export function spotlightFromSubmission(submission) {
  return sanitizeSpotlight({
    ...submission,
    headline: submission.headline || 'Add a headline',
    story: submission.message,
  })
}

/** A draft spotlight for an award winner; the admin still writes the story. */
export function spotlightFromWinner({ name, photoUrl, category, season }) {
  return sanitizeSpotlight({
    kind: 'student',
    name,
    headline: `${category}, ${season}`,
    photo_url: photoUrl,
    bio: `${name} won ${category} at ${season}.`,
    achievements: [`${category} (${season})`],
  })
}

/** Winners of each category from `award_tally` rows. Ties all win; a category with no votes has no winner. */
export function awardWinners(categories, nominees, tally) {
  return categories.flatMap((category) => {
    const rows = tally.filter((row) => row.category_id === category.id)
    const top = Math.max(0, ...rows.map((row) => Number(row.votes)))
    if (!top) return []
    return rows
      .filter((row) => Number(row.votes) === top)
      .map((row) => nominees.find((nominee) => nominee.id === row.nominee_id))
      .filter(Boolean)
      .map((nominee) => ({ name: nominee.name, photoUrl: nominee.photo_url, category: category.title }))
  })
}

/** The Lagos-independent year of a publish timestamp, used by the archive filters. */
export function publishedYear(row) {
  const year = /^(\d{4})-/.exec(String(row?.published_at ?? ''))
  return year ? year[1] : ''
}

export function filterArchive(rows, { kind = '', year = '', level = '', query = '' } = {}) {
  const needle = query.trim().toLowerCase()
  return rows.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      (!year || publishedYear(row) === year) &&
      (!level || row.level_or_year === level) &&
      (!needle || `${row.name} ${row.headline}`.toLowerCase().includes(needle)),
  )
}
