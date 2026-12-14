import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { QUESTION_TYPES } from '../api/_lib/quizTypes.js'
import { THEME_MUSIC } from '../api/_lib/quizTheme.js'
import { hasMusicStyle } from '../src/features/quiz/lib/quizSound.js'

// Postgres checks every constraint on a row, not just the newest one. `quiz_questions` carries two: a column-level
// `check (type in (...))` added inline when the column was introduced, and the row-level `quiz_questions_shape` that
// later migrations drop and rebuild. A type added to only one of them is refused by the other, and the row insert
// fails with a constraint violation the editor reports as a toast and nothing else.
//
// That is how `order` and `diagram` reached production unable to be saved: the shape constraint listed them and the
// column constraint did not. So the type list in that column constraint is read out of the migrations and compared
// against the registry, rather than trusting anyone to remember both.

const migrations = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql'))
// Windows checkouts give these files CRLF, so every pattern below is matched against normalised text.
const read = (file) => readFileSync(`supabase/migrations/${file}`, 'utf8').replace(/\r\n/g, '\n')
// Comments are stripped because these migrations explain the constraint in prose that quotes its own SQL, and a
// pattern will happily match the explanation instead of the statement.
const readSql = (file) => read(file).replace(/--[^\n]*/g, '')
const all = migrations.map(read).join('\n')
const allSql = migrations.map(readSql).join('\n')

const types = QUESTION_TYPES.map((t) => t.id ?? t).filter(Boolean)

describe('the quiz_questions type constraints accept every type the app can author', () => {
  it('the column-level type check lists all of them', () => {
    // Two forms write this list: the inline `add column type ... check (type in (...))` that created it, and the
    // `add constraint quiz_questions_type_check check (...)` that later replaced it. Only the LAST definition of the
    // named constraint is installed, so that is the one to read; the inline form is only a fallback for a database
    // that never got the widening migration.
    const named = migrations.filter((f) => read(f).includes('add constraint quiz_questions_type_check'))
    const source = named.length > 0 ? readSql(named[named.length - 1]) : allSql
    const line = source.match(/check \(\s*type in \(([\s\S]*?)\)/)?.[1] ?? source.match(/add column type[^,]*check \(type in \(([\s\S]*?)\)\)/)?.[1]
    expect(line, 'no migration defines a type check on quiz_questions.type').toBeTruthy()
    const listed = line.split(',').map((s) => s.trim().replace(/^'|'$/g, ''))
    for (const type of types) expect(listed, `"${type}" is missing from the live quiz_questions_type_check`).toContain(type)
  })

  it('the row-level shape constraint accepts all of them', () => {
    // Several migrations define quiz_questions_shape and each drops the previous one, so the definition that matters
    // is the LAST one in timestamp order. Checking the first would pass on a constraint the database no longer has.
    const defs = migrations.filter((f) => read(f).includes('add constraint quiz_questions_shape'))
    expect(defs.length, 'quiz_questions_shape was not found in any migration').toBeGreaterThan(0)
    const latest = readSql(defs[defs.length - 1])
    const block = latest.match(/add constraint quiz_questions_shape check \(([\s\S]*?)\)\s*;/)?.[1]
    expect(block, 'the shape constraint body could not be read').toBeTruthy()
    for (const type of types) {
      expect(block, `"${type}" is missing from the live quiz_questions_shape in ${defs[defs.length - 1]}`).toContain(`type = '${type}'`)
    }
  })

  it('no migration after the widening one re-narrows the list', () => {
    // The file that introduced the column legitimately writes `add column type` with a five-type list; that is the
    // history, not a regression. What would be a regression is a LATER file writing another narrow inline check, which
    // would install alongside the widened one and quietly undo it for any type it omits.
    const widenedAt = migrations.findIndex((f) => readSql(f).includes('add constraint quiz_questions_type_check'))
    expect(widenedAt, 'the type check is never widened, which the first test already reports').toBeGreaterThanOrEqual(0)
    for (const file of migrations.slice(widenedAt + 1)) {
      expect(readSql(file).includes('add column type'), `${file} re-narrows the type check after it was widened`).toBe(false)
    }
  })

  it('the widening migration exists and names the constraint Postgres generated', () => {
    // The inline check gets this name automatically, so a migration that says `drop constraint if exists` on any other
    // name would be a no-op and the old list would survive.
    expect(all, 'no migration drops the auto-named quiz_questions_type_check').toContain('drop constraint if exists quiz_questions_type_check')
    expect(all, 'no migration re-adds quiz_questions_type_check').toContain('add constraint quiz_questions_type_check')
  })
})

// A rebuild is "history, then migrations", so a guard that reads one half cannot prove it works. The original
// page_banners rows and the outlines table both live in supabase/history.
const history = readdirSync('supabase/history').filter((f) => f.endsWith('.sql'))
const allTrackedSql = [
  ...history.map((f) => readFileSync(`supabase/history/${f}`, 'utf8').replace(/\r\n/g, '\n').replace(/--[^\n]*/g, '')),
  ...migrations.map(readSql),
].join('\n')

describe('every editable page has a banner row a rebuild would seed', () => {
  it('the admin editor\'s page list matches the insert statements', () => {
    // Update-only is the right save path, so the row is the only thing that makes a page editable. Every key the
    // editor offers must therefore come from tracked SQL; one that does not fails silently in production.
    const source = readFileSync('src/features/admin/pages/AdminPageBanners.jsx', 'utf8').replace(/\r\n/g, '\n')
    const pages = [...(source.match(/const PAGES = \[([\s\S]*?)\]/)?.[1] ?? '').matchAll(/\{\s*key:\s*'([^']+)'/g)].map((m) => m[1])
    expect(pages.length, 'the PAGES array could not be read').toBeGreaterThan(0)

    const inserts = [...allTrackedSql.matchAll(/insert\s+into\s+public\.page_banners[\s\S]*?;/gi)].map((m) => m[0])
    const seeded = new Set(inserts.flatMap((block) => [...block.matchAll(/\(\s*'([a-z_]+)'\s*,/g)].map((m) => m[1])))

    for (const page of pages) expect(seeded, `no tracked SQL inserts a page_banners row for "${page}"`).toContain(page)
  })

  it('every banner key a page reads is one the editor can edit', () => {
    // The reverse direction: a page can read a key the editor never lists, as /follow did, and then its copy
    // is the JSX fallback forever with no way to change it. The admin list is the only editing surface.
    const source = readFileSync('src/features/admin/pages/AdminPageBanners.jsx', 'utf8').replace(/\r\n/g, '\n')
    const pages = [...(source.match(/const PAGES = \[([\s\S]*?)\]/)?.[1] ?? '').matchAll(/\{\s*key:\s*'([^']+)'/g)].map((m) => m[1])

    const files = readdirSync('src', { recursive: true }).filter((f) => String(f).endsWith('.jsx'))
    const used = new Set()
    for (const file of files) {
      const text = readFileSync(`src/${file}`, 'utf8')
      for (const match of text.matchAll(/usePageBanner\('([^']+)'\)/g)) used.add(match[1])
    }
    expect(used.size, 'no usePageBanner call was found').toBeGreaterThan(0)
    for (const key of used) expect(pages, `"${key}" is read by a page but missing from AdminPageBanners`).toContain(key)
  })
})

describe('every outlines column the app reads has DDL', () => {
  it('the two name columns are created by tracked SQL', () => {
    // These are read by src/lib/outlinePdf.js, src/pages/outlines/OutlineDetail.jsx and
    // src/features/admin/pages/config/outlinesAdminConfig.js but were added through the dashboard, so a rebuild produced a
    // table the editor writes to and PostgREST rejects. The list is explicit rather than scanned out of the JSX: an
    // incidental property would fail a scan without being a column.
    for (const column of ['past_questions_name', 'lecturer_notes_name']) {
      const ddl = new RegExp(`add column (?:if not exists )?${column}\\b`)
      expect(allTrackedSql, `no tracked SQL creates outlines.${column}`).toMatch(ddl)
    }
  })
})

describe('every holiday preset\'s music id is a loop the studio offers', () => {
  it('the seeded and re-pointed presets only name styles the engine can play', () => {
    // A preset naming a music id the studio does not offer is not an error the admin sees: sanitizeTheme settles
    // it to 'off' the moment the row is read, so the holiday theme silently ships with no track. The list moves
    // in THEME_MUSIC, so the migration text is checked against the live list rather than a copy of it.
    const seeded = [...allTrackedSql.matchAll(/"music":\s*"([a-z-]+)"/g)].map((m) => m[1])
    expect(seeded.length, 'no preset music ids were found in the migrations').toBeGreaterThan(0)
    for (const id of new Set(seeded)) {
      expect(Object.hasOwn(THEME_MUSIC, id), `no preset may name "${id}": it is not in THEME_MUSIC`).toBe(true)
      expect(hasMusicStyle(id), `no preset may name "${id}": the engine cannot generate it`).toBe(true)
    }
  })

  it('the preset re-point migration only moves a row still holding the seeded value', () => {
    // The guard is what stops a re-apply from overwriting music the owner chose. Each update's WHERE clause has to
    // carry both the row id and the value 20261020120000 seeded, or the re-run is an unconditional overwrite.
    const file = read('20261021103000_holiday_preset_music.sql').replace(/--[^\n]*/g, '')
    const updates = [...file.matchAll(/update\s+public\.holiday_themes[\s\S]*?;/gi)].map((m) => m[0])
    expect(updates.length, 'the re-point migration has no update statements').toBe(4)
    for (const sql of updates) {
      expect(sql, 'an update is missing its guarded value').toMatch(/quiz\s*#>>\s*'\{design,sound,music\}'\s*=\s*'/)
      expect(sql, 'an update is missing its row id').toMatch(/where id = '[a-z0-9-]+'/)
    }
  })
})

describe('the analytics dashboard keeps its gate and its privacy rules', () => {
  const analyticsFile = () => {
    const files = migrations.filter((f) => read(f).includes('create or replace function public.admin_analytics'))
    expect(files.length, 'no migration defines admin_analytics').toBeGreaterThan(0)
    return readSql(files[files.length - 1])
  }

  it('admin_analytics is security definer and re-checks is_admin itself', () => {
    // The function bypasses RLS to read page_views and the owner-gated queues consistently, so the
    // predicate inside the body is the only access control. A later `create or replace` that drops it
    // would hand every signed-in account the whole dashboard.
    const source = analyticsFile()
    expect(source).toMatch(/security definer/)
    expect(source).toMatch(/if not public\.is_admin\(\) then/)
  })

  it('buckets days in Lagos time, not the server\'s UTC clock', () => {
    expect(analyticsFile()).toMatch(/at time zone 'Africa\/Lagos'/)
  })

  it('record_page_view drops the admin area, the API and the quiz clients', () => {
    const files = migrations.filter((f) => read(f).includes('create or replace function public.record_page_view'))
    expect(files.length, 'no migration defines record_page_view').toBeGreaterThan(0)
    const source = readSql(files[files.length - 1])
    expect(source).toMatch(/security definer/)
    for (const prefix of ['/admin/', '/api/', '/play/']) {
      expect(source, `record_page_view no longer refuses ${prefix}`).toContain(`'${prefix}%'`)
    }
    expect(source, 'the kill switch is no longer checked server-side').toMatch(/feature_flags where key = 'analytics' and not enabled/)
  })

  it('page_views is readable by admins only and writable by nobody through PostgREST', () => {
    expect(allSql).toMatch(/revoke all on public\.page_views from anon, authenticated/)
    expect(allSql).toMatch(/create policy page_views_select_admin on public\.page_views/)
    expect(allSql, 'page_views must not grant insert to a client').not.toMatch(/grant insert[^;]*page_views/i)
  })

  it('the purge job also expires page views', () => {
    // Re-declaring purge_old_data replaces the whole body, so losing this line would silently stop
    // expiry for every table it touches, not just the new one. Read from the latest declaration:
    // admin_analytics has been re-declared since, and the two functions move independently.
    const files = migrations.filter((f) => read(f).includes('create or replace function public.purge_old_data'))
    expect(files.length, 'no migration defines purge_old_data').toBeGreaterThan(0)
    const source = readSql(files[files.length - 1])
    expect(source).toContain('delete from public.contact_messages')
    expect(source).toContain('delete from public.error_log')
    expect(source).toContain('delete from public.page_views')
  })
})

describe('report a problem', () => {
  const reportFile = '20261031100000_report_a_problem.sql'

  it('adds the four columns and closes the category list', () => {
    const source = readSql(reportFile)
    expect(source).toMatch(/add column if not exists kind text not null default 'message'/)
    expect(source).toMatch(/add column if not exists category text/)
    expect(source).toMatch(/add column if not exists page_url text/)
    expect(source).toMatch(/add column if not exists page_title text/)
    expect(source).toMatch(/kind in \('message', 'report'\)/)
    expect(source).toContain("'broken_link', 'wrong_info', 'outdated', 'other'")
  })

  it('a plain message still requires a name, an email and a message', () => {
    // Dropping the column-level nullability is what lets a report carry no reply address. Without
    // this row-level check, a contact message could then be saved with all three missing.
    const source = readSql(reportFile)
    const check = source.match(/add constraint contact_messages_shape_check check \(([\s\S]*?)\);/)?.[1] ?? ''
    expect(check, 'the shape check could not be read').toBeTruthy()
    expect(check).toMatch(/kind = 'message'[\s\S]*name is not null[\s\S]*email is not null[\s\S]*message is not null/)
    expect(check, 'a report must not be able to claim an off-site page').toMatch(/page_url like '\/%' /)
    expect(check).toMatch(/char_length\(coalesce\(message, ''\)\) <= 1000/)
  })

  it('seeds the reports flag off', () => {
    expect(readSql(reportFile)).toMatch(/insert into public\.feature_flags \(key, enabled\) values \('reports', false\)/)
  })

  it('the contact alert skips reports', () => {
    // The alert function is shared by three tables and re-declared wholesale, so the guard is
    // asserted rather than assumed: without it every bug report emails the owner.
    const source = readSql(reportFile)
    expect(source).toMatch(/TG_TABLE_NAME = 'contact_messages' and \(to_jsonb\(NEW\)->>'kind'\) = 'report'/)
    expect(source).toContain("when 'contact_messages' then 'https://www.nammeshub.com.ng/api/webhook-contact'")
    expect(source).toContain('create trigger contact_messages_notify after insert on public.contact_messages')
  })

  it('the browser still cannot insert into contact_messages directly', () => {
    expect(allSql).toContain('revoke insert on public.contact_messages from anon, authenticated')
  })
})

describe('news slugs', () => {
  const slugFile = '20261031110000_news_slug.sql'

  it('fills a null slug from the title before the row is written', () => {
    const source = readSql(slugFile)
    expect(source).toMatch(/create trigger news_set_slug before insert on public\.news/)
    expect(source).toMatch(/new\.slug := public\.news_slug\(new\.title, new\.id\)/)
    expect(source).toMatch(/add column if not exists slug text/)
    // `if not exists` is a re-run affordance, not a weaker constraint: building the index still
    // fails if two rows ended up with the same slug.
    expect(source).toContain('create unique index if not exists news_slug_key on public.news (slug)')
  })

  it('gives two posts with the same title different slugs', () => {
    // The generator must consult the table, not just slugify: a title-only rule would hand the
    // second post a slug the unique index refuses, and the insert would fail at the admin's end.
    const source = readSql(slugFile)
    expect(source, 'news_slug must check for a clash').toMatch(/while exists \(select 1 from public\.news where slug = candidate\)/)
    expect(source).toMatch(/\[\^a-zA-Z0-9\]\+/)
    expect(source).toMatch(/length\(base\) > 60/)
  })

  it('backfills the rows that already exist', () => {
    const source = readSql(slugFile)
    expect(source).toMatch(/for v_id, v_title in\s+select id, title from public\.news where slug is null/)
    expect(source).toMatch(/update public\.news set slug = public\.news_slug\(v_title, v_id\)/)
  })

  it('types news_slug the way the table is typed', () => {
    // `news.id` is a readable text key, not a uuid. A uuid parameter matches no call at insert
    // time, and makes the backfill fail on its first row with 22P02.
    const source = readSql(slugFile)
    expect(source).toMatch(/news_slug\(p_title text, p_id text\)/)
    expect(source, 'the uuid overload has to be dropped, not shadowed').toMatch(
      /drop function if exists public\.news_slug\(text, uuid\)/,
    )
  })

  it('never feeds a record field to news_slug', () => {
    // A loop over `row record` looks the same and fails at apply time: a record field has no
    // static type, so the call is resolved as news_slug(text, text) and Postgres answers 42883.
    // Typed variables are the fix, and this is the assertion that keeps them.
    const source = readSql(slugFile)
    expect(source).not.toMatch(/public\.news_slug\(row\./)
    expect(source).toMatch(/v_id text/)
    expect(source).toMatch(/v_title text/)
  })

  it('an approved non-owner edit cannot rewrite a published URL', () => {
    // apply_change_request names every column it writes. `slug` must NOT appear in the news update
    // branch: the payload never carries one, and naming it there would null out every article's URL
    // the first time a queued edit is approved.
    const files = migrations.filter((f) => read(f).includes('entity_type = \'news\''))
    expect(files.length, 'no migration defines the news branch of apply_change_request').toBeGreaterThan(0)
    const source = readSql(files[files.length - 1])
    const update = source.match(/update public\.news set([\s\S]*?)where id = req\.record_id/)?.[1] ?? ''
    expect(update, 'the news update branch could not be read').toBeTruthy()
    expect(update).not.toMatch(/\bslug\b/)
  })

  it('seeds the news_share flag off', () => {
    expect(readSql(slugFile)).toMatch(/insert into public\.feature_flags \(key, enabled\) values \('news_share', false\)/)
  })

  it('rewrites /news/ before the SPA catch-all', () => {
    // Rewrites are evaluated in order; after the catch-all, every article URL would be answered by
    // index.html and no preview would ever be generated.
    const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
    const sources = config.rewrites.map((r) => r.source)
    const newsIndex = sources.findIndex((s) => s.startsWith('/news/'))
    const catchAllIndex = sources.findIndex((s) => s.includes('((?!api/|assets/)'))
    expect(newsIndex, 'no /news/ rewrite').toBeGreaterThan(-1)
    expect(catchAllIndex, 'no SPA catch-all rewrite').toBeGreaterThan(-1)
    expect(newsIndex).toBeLessThan(catchAllIndex)
  })
})

describe('opportunity listings', () => {
  const listingFile = '20261211120000_opportunity_listings.sql'

  it('adds the four optional columns and leaves them nullable', () => {
    const source = readSql(listingFile)
    for (const column of ['description', 'eligibility', 'documents', 'image_url']) {
      expect(source, `${column} is missing from the migration`).toMatch(
        new RegExp(`add column if not exists ${column} text`),
      )
    }
    expect(source).not.toMatch(/\bdescription text (not null|default)/)
  })

  it('seeds the opportunities_share flag off', () => {
    expect(readSql(listingFile)).toMatch(
      /insert into public\.feature_flags \(key, enabled\) values \('opportunities_share', false\)/,
    )
  })

  it('has a rollback that drops the columns and the flag', () => {
    const rollback = readFileSync(
      'supabase/rollbacks/20261211120000_opportunity_listings.rollback.sql',
      'utf8',
    ).replace(/--[^\n]*/g, '')
    for (const column of ['description', 'eligibility', 'documents', 'image_url']) {
      expect(rollback).toMatch(new RegExp(`drop column if exists ${column}`))
    }
    expect(rollback).toMatch(/delete from public\.feature_flags where key = 'opportunities_share'/)
  })

  it('rewrites /opportunities/ before the SPA catch-all', () => {
    const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
    const sources = config.rewrites.map((r) => r.source)
    const listingIndex = sources.findIndex((s) => s.startsWith('/opportunities/'))
    const catchAllIndex = sources.findIndex((s) => s.includes('((?!api/|assets/)'))
    expect(listingIndex, 'no /opportunities/ rewrite').toBeGreaterThan(-1)
    expect(catchAllIndex, 'no SPA catch-all rewrite').toBeGreaterThan(-1)
    expect(listingIndex).toBeLessThan(catchAllIndex)
    // `/opportunities` itself must keep reaching the list page, so the rewrite may not match it.
    expect(sources[listingIndex]).not.toBe('/opportunities/(.*)')
  })
})

describe('rate the hub', () => {
  const feedbackFile = '20261031120000_hub_feedback.sql'
  const rollupFile = '20261031130000_inbox_and_analytics_rollup.sql'
  const latestAdminInbox = () => {
    const files = migrations.filter((f) => read(f).includes('function public.admin_inbox()'))
    expect(files.length, 'no migration defines admin_inbox()').toBeGreaterThan(0)
    return readSql(files[files.length - 1])
  }
  const latestAnalytics = () => {
    const files = migrations.filter((f) => read(f).includes('create or replace function public.admin_analytics'))
    expect(files.length, 'no migration defines admin_analytics').toBeGreaterThan(0)
    return readSql(files[files.length - 1])
  }

  it('creates hub_feedback with no insert path for a browser', () => {
    const source = readSql(feedbackFile)
    expect(source).toMatch(/create table if not exists public\.hub_feedback/)
    expect(source).toMatch(/rating smallint not null check \(rating between 1 and 5\)/)
    expect(source).toMatch(/revoke all on public\.hub_feedback from anon, authenticated/)
    expect(source, 'hub_feedback must not grant insert to a client').not.toMatch(/grant insert[^;]*hub_feedback/i)
    // No insert policy either: a grant without a policy would still be refused by RLS, but stating
    // both is what stops the next migration from "fixing" the missing grant.
    expect(source, 'hub_feedback must not gain an insert policy').not.toMatch(/policy[^;]*hub_feedback[^;]*insert/is)
  })

  it('lets admins read and update it, enforced in the database', () => {
    const source = readSql(feedbackFile)
    expect(source).toMatch(/create policy hub_feedback_select_admin[\s\S]*?is_admin\(\)/)
    expect(source).toMatch(/create policy hub_feedback_update_admin[\s\S]*?with check \(\(select public\.is_admin\(\)\)\)/)
    expect(source).toMatch(/grant select, update on public\.hub_feedback to authenticated/)
  })

  it('seeds the feedback flag off and never expires the rows', () => {
    expect(readSql(feedbackFile)).toMatch(/insert into public\.feature_flags \(key, enabled\) values \('feedback', false\)/)
    const purge = migrations.filter((f) => read(f).includes('create or replace function public.purge_old_data'))
    expect(readSql(purge[purge.length - 1]), 'feedback is an average over time, not an inbox').not.toContain('hub_feedback')
  })

  it('widens the seen-table constraint to the two new categories', () => {
    const source = readSql(rollupFile)
    const constraint = source.match(/admin_inbox_seen_category_check check \(category in\s*\(([\s\S]*?)\)/)?.[1] ?? ''
    expect(constraint, 'the constraint could not be read').toBeTruthy()
    expect(constraint).toContain("'reports'")
    expect(constraint).toContain("'feedback'")
    expect(source).toMatch(/drop constraint if exists admin_inbox_seen_category_check/)
  })

  it('announces a report once, as a report, and a rating once', () => {
    const source = latestAdminInbox()
    // The messages source must exclude reports or every report is announced twice, once mislabelled.
    const messages = source.match(/select 'messages'::text as category[\s\S]*?from public\.contact_messages m[\s\S]*?and m\.created_at/)?.[0] ?? ''
    expect(messages, 'the messages source could not be read').toContain("m.kind = 'message'")
    expect(source).toMatch(/select 'reports'::text as category, m\.id::text, 'New problem report'/)
    expect(source).toMatch(/select 'feedback'::text as category, f\.id::text/)
    // Both new categories have a handled state, so both need an outstanding count or the bell can
    // never be emptied.
    expect(source).toMatch(/select 'reports', count\(\*\)::int[\s\S]*?kind = 'report' and handled_at is null/)
    expect(source).toMatch(/select 'feedback', count\(\*\)::int[\s\S]*?where not handled/)
  })

  it('keeps reports out of the unanswered-messages number and in one of their own', () => {
    const source = latestAnalytics()
    expect(source, 'a report would make "unanswered" climb forever').toMatch(
      /'unhandledMessages', \(select count\(\*\) from public\.contact_messages where kind = 'message' and handled_at is null\)/,
    )
    expect(source).toMatch(/'unhandledReports', \(select count\(\*\) from public\.contact_messages where kind = 'report'/)
    expect(source).toMatch(/'reports', jsonb_build_object/)
    expect(source).toMatch(/'feedback', jsonb_build_object/)
    expect(source, 'the average must read all time, not the window').toMatch(/'average', \(select coalesce\(round\(avg\(rating\)::numeric, 1\), 0\) from public\.hub_feedback\)/)
  })

  it('resolves a top-content news path by slug as well as by id', () => {
    const source = latestAnalytics()
    expect(source).toMatch(/left join public\.news n\s*on t\.path = '\/news\/' \|\| n\.id or t\.path = '\/news\/' \|\| n\.slug/)
  })
})
describe('HOD Games schema stays public-read and admin-write', () => {
  const hodFile = '20261129120000_hod_games.sql'
  const hod = () => readSql(hodFile)
  const TABLES = [
    'hod_editions', 'hod_sports', 'hod_teams', 'hod_players',
    'hod_matches', 'hod_placements', 'hod_sponsors',
  ]

  it('creates all seven tables', () => {
    for (const table of TABLES) {
      expect(hod(), `no create table for ${table}`).toContain(`create table public.${table} (`)
    }
  })

  it('lets anon read and not write', () => {
    const sql = hod()
    expect(sql).toContain('grant select on')
    expect(sql).toMatch(/grant select on[\s\S]*?to anon;/)
    // A write grant to anon would make the public page a write surface, RLS or not.
    expect(sql).not.toMatch(/grant[^;]*insert[^;]*to anon/)
  })

  it('keeps the one-current-edition invariant', () => {
    expect(hod()).toMatch(/create unique index hod_editions_one_current[\s\S]*?where is_current/)
  })

  it('refuses a final without both scores, and a level shootout', () => {
    const sql = hod()
    expect(sql).toContain('hod_matches_final_has_score')
    expect(sql).toContain("check (status <> 'final' or (home_score is not null and away_score is not null))")
    expect(sql).toContain('hod_matches_pens_decided')
    expect(sql).toContain('home_pens <> away_pens')
  })

  it('enforces MFA on every table', () => {
    const sql = hod()
    for (const table of TABLES) {
      expect(sql, `${table} is missing from the MFA loop`).toContain(`'${table}'`)
    }
    expect(sql.match(/create policy mfa_required_insert/g)?.length).toBe(1)
  })

  it('seeds the kill switch off', () => {
    expect(hod()).toMatch(/insert into public\.feature_flags \(key, enabled\) values \('hod_games', false\)/)
  })
})

describe('HOD fan engagement keeps identity out of the public schema', () => {
  const file = '20261129130000_hod_fan_engagement.sql'
  const sql = readSql(file)
  const TABLES = [
    'hod_potm_ballots', 'hod_potm_nominees', 'hod_potm_votes',
    'hod_prediction_entrants', 'hod_predictions',
  ]

  it('creates the five tables and adds photo_url to fixtures', () => {
    for (const table of TABLES) {
      expect(sql, `no create table for ${table}`).toContain(`create table public.${table} (`)
    }
    expect(sql).toMatch(/alter table public\.hod_matches[\s\S]*?add column photo_url text/)
    expect(sql).toContain("photo_url ~ '^https://'")
  })

  it('shows the shortlist but never a vote, entry or prediction to anon', () => {
    expect(sql).toMatch(/grant select on public\.hod_potm_ballots, public\.hod_potm_nominees to anon;/)
    for (const table of ['hod_potm_votes', 'hod_prediction_entrants', 'hod_predictions']) {
      expect(sql, `${table} must not be anon-readable`).not.toMatch(
        new RegExp(`grant (select|insert|update|delete)[^;]*${table}[^;]*to anon`),
      )
    }
    // The write path is the service role behind Turnstile, not the browser.
    for (const table of TABLES) {
      expect(sql, `${table} is missing from the MFA loop`).toContain(`'${table}'`)
    }
  })

  it('stores only a 64-hex device hash, and one vote per device per match', () => {
    expect((sql.match(/device_hash ~ '\^\[a-f0-9\]\{64\}\$'/g) ?? []).length).toBe(2)
    expect(sql).toContain('unique (match_id, device_hash)')
    expect(sql).toContain('unique (edition_id, device_hash)')
    expect(sql).toContain('hod_potm_votes_one_choice')
    expect(sql).toContain('(nominee_id is null) <> (write_in_name is null)')
    expect(sql).toContain('unique (entrant_id, match_id)')
  })

  // The 130000 migration is the one that shipped 5/2; 150000 is what moves the edition to 3/1, and its own
  // describe below pins the new arithmetic. Rewriting history here would make the applied migration and the
  // repository disagree.
  it('keeps the scoreline arithmetic in SQL, 5 exact and 2 for the right result', () => {
    expect(sql).toMatch(/create or replace function public\.hod_prediction_points\([\s\S]*?\)\s*returns int\s*language sql\s*immutable/)
    expect(sql).toMatch(/pred_home = actual_home and pred_away = actual_away then 5/)
    expect(sql).toMatch(/sign\(pred_home::numeric - pred_away\) = sign\(actual_home::numeric - actual_away\) then 2/)
  })

  it('gates every public RPC behind the flag and security definer', () => {
    for (const name of ['hod_potm_tally', 'hod_potm_winners', 'hod_leaderboard', 'hod_my_leaderboard', 'hod_my_predictions']) {
      const body = sql.slice(sql.indexOf(`function public.${name}(`))
      expect(body, name).toContain('security definer')
      expect(body.slice(0, 2000), `${name} must read the flag`).toContain("'hod_fan'")
    }
    expect(sql).toMatch(/grant execute on function[\s\S]*?public\.hod_leaderboard\(uuid\)[\s\S]*?to anon, authenticated;/)
  })

  it('promotes a write-in only for an admin', () => {
    const body = sql.slice(sql.indexOf('function public.hod_potm_promote'))
    expect(body).toContain('if not public.is_admin() then')
    expect(body).toMatch(/update public\.hod_potm_votes[\s\S]*?set nominee_id = v_nominee, write_in_name = null/)
    expect(sql).toMatch(/grant execute on function public\.hod_potm_promote\(uuid, text\) to authenticated;/)
  })

  it('seeds a second, independent kill switch off', () => {
    expect(sql).toMatch(/insert into public\.feature_flags \(key, enabled\) values \('hod_fan', false\)/)
  })

  it('has a rollback that drops the functions before their tables', () => {
    const rollback = readFileSync('supabase/rollbacks/20261129130000_hod_fan_engagement.rollback.sql', 'utf8')
      .replace(/\r\n/g, '\n')
    expect(rollback.indexOf('drop function if exists public.hod_leaderboard')).toBeLessThan(
      rollback.indexOf('drop table if exists public.hod_predictions'),
    )
    for (const table of TABLES) expect(rollback).toContain(`drop table if exists public.${table};`)
    expect(rollback).toContain('drop column if exists photo_url')
  })
})

describe('a prediction can be a pick instead of a scoreline', () => {
  const sql = read('20261129150000_hod_prediction_kind.sql')

  it('gives each sport one of the three shapes', () => {
    expect(sql).toContain("check (prediction_kind in ('score', 'outcome', 'winner'))")
    expect(sql).toContain("update public.hod_sports set prediction_kind = 'outcome' where slug = 'chess'")
    expect(sql).toContain("update public.hod_sports set prediction_kind = 'winner' where slug in ('ludo', 'athletics')")
  })

  it('stores exactly one shape per row', () => {
    expect(sql).toContain("add column pick text check (pick in ('home', 'draw', 'away'))")
    expect(sql).toContain('(pick is null) <> (home_score is null)')
    expect(sql).toContain('(home_score is null) = (away_score is null)')
  })

  it('drops the old grading function instead of leaving a second answer installed', () => {
    expect(sql).toContain('drop function if exists public.hod_prediction_points(smallint, smallint, smallint, smallint);')
    expect(sql).toMatch(/create or replace function public\.hod_prediction_points\([\s\S]*?\)\s*returns int\s*language sql\s*immutable/)
  })

  it('scores the document’s 3 for an exact and 1 for the right result, on numeric scores', () => {
    expect(sql).toMatch(/pred_home = actual_home and pred_away = actual_away then 3/)
    expect(sql).toMatch(/sign\(pred_home - pred_away\) = sign\(actual_home - actual_away\) then 1/)
    expect(sql).toContain('actual_home numeric')
    // An exact is a 3-point row now; a leaderboard still counting 5 would report no exacts at all.
    expect(sql).toContain('filter (where scored.pts = 3)')
  })

  it('re-grants hod_my_predictions after the drop its new return type forces', () => {
    expect(sql).toContain('drop function if exists public.hod_my_predictions(uuid, text);')
    expect(sql).toContain('pick text, nickname text, level smallint')
    expect(sql).toMatch(/grant execute on function public\.hod_my_predictions\(uuid, text\) to anon, authenticated;/)
  })
})

describe('a sport carries its preset, and a match records its segments', () => {
  const sql = read('20261129160000_hod_sport_presets.sql')

  it('gives every sport a preset without pinning the list in a constraint', () => {
    expect(sql).toContain("add column preset text not null default 'football'")
    // A check listing the ten slugs would need a migration before an eleventh sport can exist.
    expect(sql).not.toMatch(/check \(preset in \(/)
    expect(sql).toContain("when 'basketball' then 'basketball'")
    expect(sql).toContain("when 'call-of-duty' then 'cod'")
    expect(sql).toContain("when 'e-football' then 'efootball'")
  })

  it('lets a result be fractional, because chess boards are halves', () => {
    expect(sql).toContain('alter column home_score type numeric(6, 1)')
    expect(sql).toContain('alter column away_score type numeric(6, 1)')
  })

  it('stores halves, quarters, sets, boards, maps and games in one segment table', () => {
    expect(sql).toContain('create table public.hod_match_segments')
    expect(sql).toContain('segment_no smallint not null check (segment_no between 1 and 9)')
    expect(sql).toContain('unique (match_id, segment_no)')
    // An unfilled segment is a placeholder, not a 0-0, so both scores stay nullable.
    expect(sql).toMatch(/home numeric\(6, 1\) check \(home is null or home >= 0\)/)
  })

  it('keys a player stat line by match, player and optional segment', () => {
    expect(sql).toContain('create table public.hod_match_player_stats')
    expect(sql).toContain('hod_match_player_stats_whole_key')
    expect(sql).toContain('where segment_no is null')
    expect(sql).toContain('hod_match_player_stats_segment_key')
  })

  it('is public-read and admin-write, under the same MFA loop as the other HOD tables', () => {
    expect(sql).toContain('grant select on public.hod_match_segments, public.hod_match_player_stats to anon;')
    for (const table of ['hod_match_segments', 'hod_match_player_stats']) {
      expect(sql, `${table} is missing from the MFA loop`).toContain(`'${table}'`)
    }
    expect(sql).toContain('create index hod_match_segments_match_idx')
  })

  it('has a rollback that can undo it', () => {
    const rollback = readFileSync('supabase/rollbacks/20261129160000_hod_sport_presets.rollback.sql', 'utf8')
      .replace(/\r\n/g, '\n')
    expect(rollback).toContain('drop table if exists public.hod_match_player_stats;')
    expect(rollback).toContain('drop table if exists public.hod_match_segments;')
    expect(rollback.indexOf('drop table if exists public.hod_match_segments')).toBeLessThan(
      rollback.indexOf('alter column home_score type smallint'),
    )
  })
})

// The FK audit is a document and the migration is the fix; nothing at runtime connects the two. If a later migration
// drops one of these indexes, or somebody edits the audit list, the gap is gone from the schema and the document keeps
// claiming it is covered -- which is exactly the kind of drift that makes an audit worthless.
describe('every foreign key in the audit carries the index the migration adds', () => {
  const audit = readFileSync('docs/db/fk-index-audit-2026-11.md', 'utf8').replace(/\r\n/g, '\n')
  const rows = [...audit.matchAll(/^\| `([a-z_]+)` \| `([a-z_]+)` \|$/gm)].map(([, table, column]) => ({ table, column }))

  it('reads the audit table', () => {
    expect(rows.length, 'no foreign keys were parsed out of the audit document').toBeGreaterThan(0)
  })

  it('adds one index per audited column, named the way the audit names it', () => {
    for (const { table, column } of rows) {
      expect(allSql, `${table}(${column}) has no index in any migration`).toContain(
        `create index if not exists ${table}_${column}_idx on public.${table} (${column})`,
      )
    }
  })

  it('drops exactly those indexes in the rollback', () => {
    const rollback = readFileSync('supabase/rollbacks/20261110090000_fk_index_coverage.rollback.sql', 'utf8')
      .replace(/\r\n/g, '\n')
    for (const { table, column } of rows) {
      expect(rollback, `the rollback does not drop ${table}_${column}_idx`).toContain(
        `drop index if exists public.${table}_${column}_idx;`,
      )
    }
  })
})
