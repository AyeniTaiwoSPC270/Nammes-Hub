// What the admin palette searches, one source per type of record.
//
// Each source is a small read against a table an admin already manages, returning the same flat
// shape: enough to recognise the row, and an href to the screen that owns it. Kept declarative so
// adding a type is one entry rather than a new branch in the handler, and pure so the term cleaning
// and ranking can be tested without a database.

/** Longest term accepted; a search box is not a text field. */
export const MAX_SEARCH_TERM = 64
/** Per type, so one very common word cannot fill the whole panel. */
export const MAX_PER_SOURCE = 4

/**
 * Fold what was typed into something safe for a PostgREST `ilike` and an `or()` expression.
 *
 * `%` and `_` are wildcards, and `,` `(` `)` delimit an `or()` list: leaving any of them in lets a
 * typed search change the query's shape rather than its value. Removing them is enough here because
 * the term is only ever a substring, never a pattern the admin writes on purpose.
 */
export function cleanSearchTerm(value) {
  return String(value ?? '')
    .replace(/[%_,()*?"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SEARCH_TERM)
}

/** `%term%`, built from an already-cleaned term. */
export function searchPattern(term) {
  return `%${term}%`
}

function enc(value) {
  return encodeURIComponent(String(value ?? ''))
}

function text(value, fallback = '') {
  return String(value ?? '').trim() || fallback
}

/**
 * Dates are shown as a plain day. The palette is a recognition aid, not a report, and an ISO
 * timestamp is noise next to a title.
 */
function dayLabel(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function orFilter(columns, term) {
  const pattern = searchPattern(term)
  return columns.map((column) => `${column}.ilike.${pattern}`).join(',')
}

async function query(db, table, { select, columns, extra, order, limit = MAX_PER_SOURCE }) {
  let request = db.from(table).select(select)
  if (columns?.length) request = request.or(orFilter(columns, extra.term))
  if (order) request = request.order(order.column, { ascending: order.ascending ?? true })
  const { data, error } = await request.limit(limit)
  if (error) throw error
  return data ?? []
}

export const SEARCH_SOURCES = [
  {
    id: 'users',
    group: 'People',
    icon: 'group',
    async run(db, term) {
      const rows = await query(db, 'profiles', {
        select: 'user_id, full_name, student_id',
        columns: ['full_name', 'student_id'],
        extra: { term },
        order: { column: 'full_name', ascending: true },
      })
      return rows.map((row) => ({
        id: `user:${row.user_id}`,
        title: text(row.full_name, row.student_id),
        subtitle: [row.student_id, 'Student account'].filter(Boolean).join(' · '),
        href: `/admin/users?q=${enc(row.student_id || row.full_name)}`,
      }))
    },
  },
  {
    id: 'merch-orders',
    group: 'Merch',
    icon: 'storefront',
    async run(db, term) {
      const rows = await query(db, 'merch_orders', {
        select: 'id, order_code, item_name, full_name, phone, status',
        columns: ['order_code', 'full_name', 'phone', 'item_name'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `merch-order:${row.id}`,
        title: `${row.order_code} · ${row.item_name}`,
        subtitle: [row.full_name, row.phone, row.status].filter(Boolean).join(' · '),
        href: `/admin/merch?tab=orders&q=${enc(row.order_code)}`,
      }))
    },
  },
  {
    id: 'merch-items',
    group: 'Merch',
    icon: 'shopping_bag',
    async run(db, term) {
      const rows = await query(db, 'merch_items', {
        select: 'id, name, status, price_ngn',
        columns: ['name'],
        extra: { term },
      })
      return rows.map((row) => ({
        id: `merch-item:${row.id}`,
        title: row.name,
        subtitle: [row.status, row.price_ngn != null ? `₦${Number(row.price_ngn).toLocaleString()}` : '']
          .filter(Boolean)
          .join(' · '),
        href: `/admin/merch?tab=items&q=${enc(row.name)}`,
      }))
    },
  },
  {
    id: 'news',
    group: 'Content',
    icon: 'article',
    async run(db, term) {
      const rows = await query(db, 'news', {
        select: 'id, title, category, date, author',
        columns: ['title', 'category', 'author'],
        extra: { term },
        order: { column: 'date', ascending: false },
      })
      return rows.map((row) => ({
        id: `news:${row.id}`,
        title: row.title,
        subtitle: [row.category, dayLabel(row.date), row.author].filter(Boolean).join(' · '),
        href: `/admin/news?tab=content&q=${enc(row.title)}`,
      }))
    },
  },
  {
    id: 'events',
    group: 'Content',
    icon: 'event',
    async run(db, term) {
      const rows = await query(db, 'events', {
        select: 'id, title, date, meta, description',
        columns: ['title', 'meta', 'description'],
        extra: { term },
      })
      return rows.map((row) => ({
        id: `event:${row.id}`,
        title: row.title,
        subtitle: [row.date, row.meta].filter(Boolean).join(' · '),
        href: `/admin/events?tab=content&q=${enc(row.title)}`,
      }))
    },
  },
  {
    id: 'award-seasons',
    group: 'Awards',
    icon: 'how_to_vote',
    async run(db, term) {
      const rows = await query(db, 'award_seasons', {
        select: 'id, title, phase',
        columns: ['title'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `award-season:${row.id}`,
        title: row.title,
        subtitle: `Award season · ${row.phase}`,
        href: `/admin/awards/${row.id}/edit`,
      }))
    },
  },
  {
    id: 'award-categories',
    group: 'Awards',
    icon: 'emoji_events',
    async run(db, term) {
      const rows = await query(db, 'award_categories', {
        select: 'id, title, season_id',
        columns: ['title'],
        extra: { term },
        limit: 2,
      })
      return rows.map((row) => ({
        id: `award-category:${row.id}`,
        title: row.title,
        subtitle: 'Award category',
        href: `/admin/awards/${row.season_id}/edit`,
      }))
    },
  },
  {
    id: 'resources',
    group: 'Academics',
    icon: 'folder_open',
    async run(db, term) {
      const rows = await query(db, 'resources', {
        select: 'id, title, category, level, semester',
        columns: ['title', 'category'],
        extra: { term },
        order: { column: 'title', ascending: true },
      })
      return rows.map((row) => ({
        id: `resource:${row.id}`,
        title: row.title,
        subtitle: [row.category, `Level ${row.level}`, `Semester ${row.semester}`].filter(Boolean).join(' · '),
        href: `/admin/resources?q=${enc(row.title)}`,
      }))
    },
  },
  {
    id: 'outlines',
    group: 'Academics',
    icon: 'menu_book',
    async run(db, term) {
      const rows = await query(db, 'outlines', {
        select: 'id, code, title, lecturer, level, semester',
        columns: ['code', 'title', 'lecturer'],
        extra: { term },
        order: { column: 'code', ascending: true },
      })
      return rows.map((row) => ({
        id: `outline:${row.id}`,
        title: `${row.code} · ${row.title}`,
        subtitle: [row.lecturer, `Level ${row.level}`, `Semester ${row.semester}`].filter(Boolean).join(' · '),
        href: `/admin/outlines?q=${enc(row.code)}`,
      }))
    },
  },
  {
    id: 'timetables',
    group: 'Academics',
    icon: 'calendar_month',
    async run(db, term) {
      const rows = await query(db, 'timetables', {
        select: 'id, code, title, venue, lecturer, level',
        columns: ['code', 'title', 'venue', 'lecturer'],
        extra: { term },
        order: { column: 'start_time', ascending: true },
      })
      return rows.map((row) => ({
        id: `timetable:${row.id}`,
        title: `${row.code} · ${row.title}`,
        subtitle: [row.venue, row.lecturer, `Level ${row.level}`].filter(Boolean).join(' · '),
        href: `/admin/timetables?q=${enc(row.code)}`,
      }))
    },
  },
  {
    id: 'submissions',
    group: 'Academics',
    icon: 'fact_check',
    async run(db, term) {
      const rows = await query(db, 'outline_submissions', {
        select: 'id, title, submitted_by_email, status, type',
        columns: ['title', 'submitted_by_email'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `submission:${row.id}`,
        title: row.title,
        subtitle: [row.type, row.status, row.submitted_by_email].filter(Boolean).join(' · '),
        href: `/admin/submissions?q=${enc(row.title)}`,
      }))
    },
  },
  {
    id: 'forms',
    group: 'Engagement',
    icon: 'checklist',
    async run(db, term) {
      const rows = await query(db, 'forms', {
        select: 'id, title, description, is_accepting_responses',
        columns: ['title', 'description'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `form:${row.id}`,
        title: row.title,
        subtitle: row.is_accepting_responses ? 'Form · accepting responses' : 'Form · closed',
        href: `/admin/forms/${row.id}/edit`,
      }))
    },
  },
  {
    id: 'messages',
    group: 'Engagement',
    icon: 'mail',
    async run(db, term) {
      const rows = await query(db, 'contact_messages', {
        select: 'id, name, email, message, created_at',
        columns: ['name', 'email', 'message'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `message:${row.id}`,
        title: text(row.name, row.email),
        subtitle: [row.email, dayLabel(row.created_at)].filter(Boolean).join(' · '),
        href: `/admin/messages?q=${enc(row.name || row.email)}`,
      }))
    },
  },
  {
    id: 'broadcasts',
    group: 'Engagement',
    icon: 'campaign',
    async run(db, term) {
      const rows = await query(db, 'broadcasts', {
        select: 'id, subject, created_at, recipient_count',
        columns: ['subject'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `broadcast:${row.id}`,
        title: row.subject,
        subtitle: [`Broadcast`, dayLabel(row.created_at), `${row.recipient_count} recipients`]
          .filter(Boolean)
          .join(' · '),
        href: '/admin/broadcasts',
      }))
    },
  },
  {
    id: 'email-templates',
    group: 'Engagement',
    icon: 'code',
    async run(db, term) {
      const pattern = searchPattern(term)
      const { data, error } = await db
        .from('email_templates')
        .select('template_id')
        .ilike('template_id', pattern)
        .limit(MAX_PER_SOURCE)
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: `email-template:${row.template_id}`,
        title: row.template_id.replace(/[_-]+/g, ' '),
        subtitle: 'Email template',
        href: '/admin/email-templates',
      }))
    },
  },
  {
    id: 'quizzes',
    group: 'Quizzes',
    icon: 'quiz',
    async run(db, term) {
      const pattern = searchPattern(term)
      const { data, error } = await db
        .from('quizzes')
        .select('id, title')
        .ilike('title', pattern)
        .eq('is_custom', false)
        .eq('is_cbt', false)
        // An archived quiz is hidden behind a toggle on the library screen, so linking to it would
        // land on a page where the result is not visible.
        .is('archived_at', null)
        .limit(MAX_PER_SOURCE)
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: `quiz:${row.id}`,
        title: row.title,
        subtitle: 'Live quiz',
        href: `/admin/quizzes/${row.id}/edit`,
      }))
    },
  },
  {
    id: 'cbt-courses',
    group: 'Quizzes',
    icon: 'assignment',
    async run(db, term) {
      const rows = await query(db, 'cbt_courses', {
        select: 'id, code, title, level',
        columns: ['code', 'title'],
        extra: { term },
        order: { column: 'code', ascending: true },
      })
      return rows.map((row) => ({
        id: `cbt-course:${row.id}`,
        title: `${row.code} · ${row.title}`,
        subtitle: `CBT course · Level ${row.level}`,
        href: `/admin/cbt?q=${enc(row.code)}`,
      }))
    },
  },
  {
    id: 'cbt-exams',
    group: 'Quizzes',
    icon: 'assignment',
    async run(db, term) {
      const rows = await query(db, 'cbt_exams', {
        select: 'id, title, code, published',
        columns: ['title', 'code'],
        extra: { term },
        order: { column: 'created_at', ascending: false },
      })
      return rows.map((row) => ({
        id: `cbt-exam:${row.id}`,
        title: row.title,
        subtitle: [`CBT exam · ${row.code}`, row.published ? 'Published' : 'Draft'].join(' · '),
        href: `/admin/cbt?exam=${row.id}`,
      }))
    },
  },
  {
    id: 'hod-teams',
    group: 'HOD Games',
    icon: 'groups',
    async run(db, term) {
      const pattern = searchPattern(term)
      const { data, error } = await db
        .from('hod_teams')
        .select('id, level, name')
        .ilike('name', pattern)
        .limit(MAX_PER_SOURCE)
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: `hod-team:${row.id}`,
        title: text(row.name, `${row.level} level squad`),
        subtitle: `HOD squad · ${row.level} level`,
        href: '/admin/hod-games?tab=squads',
      }))
    },
  },
  {
    id: 'hod-players',
    group: 'HOD Games',
    icon: 'person',
    async run(db, term) {
      const rows = await query(db, 'hod_players', {
        select: 'id, full_name, role, jersey_no',
        columns: ['full_name'],
        extra: { term },
        order: { column: 'full_name', ascending: true },
      })
      return rows.map((row) => ({
        id: `hod-player:${row.id}`,
        title: row.full_name,
        subtitle: ['HOD player', row.role, row.jersey_no != null ? `#${row.jersey_no}` : ''].filter(Boolean).join(' · '),
        href: '/admin/hod-games?tab=squads',
      }))
    },
  },
  {
    id: 'hod-fixtures',
    group: 'HOD Games',
    icon: 'stadium',
    async run(db, term) {
      const rows = await query(db, 'hod_matches', {
        select: 'id, stage, slot, venue, starts_at',
        columns: ['venue'],
        extra: { term },
        order: { column: 'starts_at', ascending: true },
      })
      return rows.map((row) => ({
        id: `hod-fixture:${row.id}`,
        title: [row.venue, `${row.stage} ${row.slot}`].filter(Boolean).join(' · '),
        subtitle: ['HOD fixture', dayLabel(row.starts_at)].filter(Boolean).join(' · '),
        href: '/admin/hod-games?tab=fixtures',
      }))
    },
  },
]

/** Dedupe by result id, keeping the first (registry order = relevance order between types). */
export function mergeSearchResults(groups, limit = 40) {
  const seen = new Set()
  const merged = []
  for (const results of groups) {
    for (const result of results ?? []) {
      if (!result || seen.has(result.id)) continue
      seen.add(result.id)
      merged.push(result)
      if (merged.length >= limit) return merged
    }
  }
  return merged
}
