import { searchPattern } from './adminSearch.js'
import { isOpen, opportunityPath, todayKey } from './opportunityDeadline.js'

// The public catalogue: the five things a visitor can actually open. Quiz questions are never
// searchable, and neither is anything an admin curates behind a flag.
//
// One source per table, each returning the same flat shape the palette renders. Declarative on
// purpose: adding a type is one entry here rather than a branch in the handler, and the shaping can
// be tested against a fake client without a database.

/** Per group, so one very common word cannot bury the others. */
export const MAX_PER_GROUP = 5

function text(value, fallback = '') {
  return String(value ?? '').trim() || fallback
}

function enc(value) {
  return encodeURIComponent(String(value ?? ''))
}

async function selectRows(db, table, { columns, match, order, limit = MAX_PER_GROUP }) {
  let request = db.from(table).select(columns)
  if (match.columns.length > 1) {
    // PostgREST's `or()` list: any of these columns may hold the term.
    const pattern = searchPattern(match.term)
    request = request.or(match.columns.map((column) => `${column}.ilike.${pattern}`).join(','))
  } else {
    request = request.ilike(match.columns[0], searchPattern(match.term))
  }
  if (order) request = request.order(order.column, { ascending: order.ascending ?? true })
  const { data, error } = await request.limit(limit)
  if (error) throw error
  return data ?? []
}

/**
 * Keeps the authored order stable and puts a title that starts with the term above one that merely
 * contains it. `localeCompare` after that so the palette does not reshuffle between identical ranks.
 */
export function rankResults(items, term) {
  const needle = String(term ?? '').toLowerCase()
  return [...(items ?? [])].sort((a, b) => {
    const aTitle = String(a.title ?? '').toLowerCase()
    const bTitle = String(b.title ?? '').toLowerCase()
    const aRank = aTitle.startsWith(needle) ? 0 : 1
    const bRank = bTitle.startsWith(needle) ? 0 : 1
    if (aRank !== bRank) return aRank - bRank
    return aTitle.localeCompare(bTitle)
  })
}

export const PUBLIC_SEARCH_SOURCES = [
  {
    id: 'outlines',
    group: 'Outlines',
    icon: 'menu_book',
    async run(db, term) {
      const rows = await selectRows(db, 'outlines', {
        columns: 'id, code, title, lecturer, level, semester',
        match: { columns: ['code', 'title'], term },
        order: { column: 'code', ascending: true },
      })
      // The detail route needs all three segments, so a row missing one has nowhere to go: it is
      // dropped rather than linked to a page that will 404, and a row with no title would otherwise
      // read as a bare course code followed by a stray separator.
      return rows
        .filter((row) => text(row.code) && text(row.title) && row.level != null && row.semester != null)
        .map((row) => ({
          id: `outline:${row.id}`,
          title: `${text(row.code)} · ${text(row.title)}`,
          subtitle: [row.lecturer, `Level ${row.level}`, `Semester ${row.semester}`].filter(Boolean).join(' · '),
          href: `/outlines/${row.level}/${row.semester}/${enc(row.code)}`,
        }))
    },
  },
  {
    id: 'news',
    group: 'News',
    icon: 'article',
    async run(db, term) {
      const rows = await selectRows(db, 'news', {
        columns: 'id, title, slug, category, date',
        match: { columns: ['title'], term },
        order: { column: 'date', ascending: false },
      })
      return rows.map((row) => ({
        id: `news:${row.id}`,
        title: text(row.title),
        subtitle: [row.category, row.date].filter(Boolean).join(' · '),
        // Same resolution /news/:key does: the slug first, the legacy id second.
        href: `/news/${enc(row.slug || row.id)}`,
      }))
    },
  },
  {
    id: 'events',
    group: 'Events',
    icon: 'event',
    async run(db, term) {
      const rows = await selectRows(db, 'events', {
        columns: 'id, title, date, meta',
        match: { columns: ['title'], term },
      })
      return rows.map((row) => ({
        id: `event:${row.id}`,
        title: text(row.title),
        subtitle: [row.date, row.meta].filter(Boolean).join(' · '),
        href: `/events/${enc(row.id)}`,
      }))
    },
  },
  {
    id: 'resources',
    group: 'Resources',
    icon: 'folder_open',
    async run(db, term) {
      const rows = await selectRows(db, 'resources', {
        columns: 'id, title, category, level, semester',
        match: { columns: ['title'], term },
        order: { column: 'title', ascending: true },
      })
      return rows.map((row) => ({
        id: `resource:${row.id}`,
        title: text(row.title),
        subtitle: [row.category, `Level ${row.level}`, `Semester ${row.semester}`].filter(Boolean).join(' · '),
        href: row.level != null && row.semester != null ? `/resources/${row.level}/${row.semester}` : '/resources',
      }))
    },
  },
  {
    id: 'opportunities',
    group: 'Opportunities',
    icon: 'work',
    async run(db, term) {
      const rows = await selectRows(db, 'opportunities', {
        columns: 'id, title, org, type, deadline',
        match: { columns: ['title'], term },
      })
      // Search is a live index, not an archive: offering a closed listing is the same dead end the
      // main list avoids. The date is read in Lagos time, exactly as the list page reads it.
      const today = todayKey()
      return rows
        .filter((row) => isOpen(row.deadline, today))
        .map((row) => ({
          id: `opportunity:${row.id}`,
          title: text(row.title),
          subtitle: [row.org, row.type, row.deadline].filter(Boolean).join(' · '),
          href: opportunityPath(row.id),
        }))
    },
  },
]

/** Drops rows the shaping could not link, then ranks what is left. */
export function shapeGroup(source, rows, term) {
  return rankResults(
    (rows ?? [])
      .map((row) => ({ ...row, group: source.group, icon: source.icon }))
      .filter((row) => Boolean(row.href && row.title)),
    term,
  )
}
