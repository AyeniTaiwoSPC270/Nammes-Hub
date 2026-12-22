import { describe, it, expect } from 'vitest'
import AdminRoute from '../components/AdminRoute'
import { routes } from './index'

// The baseline is a literal, not derived from the registry, because the whole point is that a
// route disappearing has to fail here. Update this list and the doc together or the test is a
// rubber stamp. Guard nodes (path-less) are recorded by their guard, in order.
const BASELINE = [
  'maintenance',
  'offline',
  'play',
  'play/low',
  'play/history',
  'play/open',
  'battle',
  'battle/:code',
  'make',
  'set/:code',
  'practice',
  'practice/:quizId',
  '<AdminRoute>',
  'host/:sessionId',
  'cbt',
  'cbt/make',
  'cbt/:code',
  'cbt/:code/exam',
  '<Layout>',
  '(index)',
  'about',
  'excos',
  'contact',
  'privacy',
  'follow',
  'quiz',
  'forms',
  'forms/:id',
  'merch',
  'merch/orders',
  'merch/orders/:code',
  'merch/:id',
  'outlines',
  'curriculum',
  'outlines/:level',
  'outlines/:level/:semester',
  'outlines/:level/:semester/:code',
  'timetable',
  'timetable/:level',
  'cgpa',
  'resources',
  'resources/:level',
  'resources/:level/:semester',
  'events',
  'events/:id',
  'calendar',
  'hod-games',
  'hod-games/vote/:matchId',
  'hod-games/match/:matchId',
  'hod-games/predict',
  'hod-games/leaderboard',
  'hod-games/stats',
  'hod-games/teams',
  'hod-games/players',
  'hod-games/awards',
  'hod-games/hall-of-fame',
  'hod-games/unsubscribe',
  'hod-games/:sport',
  'news',
  'news/:key',
  'spotlight',
  'spotlight/nominate',
  'spotlight/unsubscribe',
  'spotlight/:slug',
  'blog',
  'blog/write',
  'blog/:slug',
  'opportunities',
  'opportunities/:id',
  'awards',
  '<GuestRoute>',
  'login',
  'signup',
  'forgot-password',
  'reset-password',
  'account',
  '<AdminRoute>',
  'admin',
  '<AdminLayout>',
  'admin/analytics',
  'admin/home',
  'admin/links',
  'admin/banners',
  'admin/news',
  'admin/handbook',
  'admin/opportunities',
  'admin/events',
  'admin/events/:id/gallery',
  'admin/resources',
  'admin/excos',
  'admin/users',
  'admin/messages',
  'admin/system',
  'admin/security',
  'admin/reviews',
  'admin/broadcasts',
  'admin/email-templates',
  'admin/outlines',
  'admin/submissions',
  'admin/timetables',
  'admin/calendar',
  'admin/merch',
  'admin/spotlight',
  'admin/blog',
  'admin/hod-games',
  'admin/holidays',
  'admin/forms',
  'admin/forms/new',
  'admin/forms/:id/edit',
  'admin/forms/:id/responses',
  'admin/quizzes',
  'admin/quizzes/new',
  'admin/quizzes/:id/edit',
  'admin/quizzes/:id/studio',
  'admin/quizzes/games/:sessionId',
  'admin/quizzes/battles',
  'admin/cbt',
  'admin/awards',
  'admin/awards/new',
  'admin/awards/:seasonId/edit',
  'admin/awards/:seasonId/categories/:categoryId/curate',
  'admin/awards/:seasonId/results',
  '*',
]

function elementName(node) {
  if (node.index) return '(index)'
  if (node.path) return node.path
  const element = node.element
  if (!element || !element.type) return '<unknown>'
  return `<${element.type.displayName ?? element.type.name}>`
}

function flatten(nodes, out = []) {
  for (const node of nodes) {
    out.push(elementName(node))
    if (node.children) flatten(node.children, out)
  }
  return out
}

const flat = flatten(routes)

describe('route registry', () => {
  it('matches the recorded baseline exactly, in order', () => {
    expect(flat).toEqual(BASELINE)
  })

  it('has no duplicate paths', () => {
    const paths = flat.filter((entry) => !entry.startsWith('<') && !entry.startsWith('('))
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('ends with the catch-all', () => {
    expect(flat.at(-1)).toBe('*')
  })

  it('keeps every admin screen behind AdminRoute', () => {
    const adminPaths = flat.filter((entry) => entry.startsWith('admin'))
    expect(adminPaths.length).toBeGreaterThan(0)
    // Walk the tree rather than the flat list: a path is guarded only if an AdminRoute sits
    // between it and the root.
    const unguarded = []
    const visit = (nodes, guarded) => {
      for (const node of nodes) {
        const isAdminGuard = node.element?.type === AdminRoute
        const isGuarded = guarded || isAdminGuard
        if (node.path?.startsWith('admin') && !isGuarded) unguarded.push(node.path)
        if (node.children) visit(node.children, isGuarded)
      }
    }
    visit(routes, false)
    expect(unguarded).toEqual([])
  })
})
