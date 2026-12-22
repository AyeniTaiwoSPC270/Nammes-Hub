// A vitals event must never carry a raw URL: `/merch/orders/NMH-A7K2` identifies an order and `/m/<uuid>` identifies a
// share link, so an unfiltered pathname puts somebody's identifier into an analytics tool. This turns a path into the
// route it belongs to before anything is sent.
//
// Deliberately not router-aware: web vitals are measured before and after navigation, and importing the router here
// would drag it into a lazily-loaded analytics chunk for one string operation.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NUMERIC = /^\d+$/
// `NMH-` is the merch order code, the only identifier the app puts in a path as a bare word.
const MERCH_CODE = /^NMH-[A-Z0-9]{4}$/i

export function routeTemplate(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '/'
  const path = pathname.split('?')[0].split('#')[0]
  const segments = path.split('/')
  const mapped = segments.map((segment) => {
    if (!segment) return segment
    if (UUID.test(segment)) return ':id'
    if (NUMERIC.test(segment)) return ':n'
    if (MERCH_CODE.test(segment)) return ':code'
    return segment
  })
  const template = mapped.join('/').replace(/\/{2,}/g, '/')
  // A spotlight slug is a person's name. The fixed pages beside the slugs keep theirs.
  const named = template.replace(/^\/(spotlight|blog)\/(?!nominate\/?$|unsubscribe\/?$|write\/?$)[^/]+/, '/$1/:slug')
  return named.length > 1 && named.endsWith('/') ? named.slice(0, -1) : named
}
