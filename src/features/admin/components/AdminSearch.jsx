import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../lib/AuthContext'
import { useOwnAdminRowQuery } from '../../../data/admins'
import { useHolidayFlag } from '../../../data/holidays'
import { useAnalyticsFlag } from '../../../data/analytics'
import { visibleAdminSections } from '../lib/adminSections'
import { buildAdminDestinations, searchDestinations } from '../lib/adminSearchIndex'
import { fetchAdminSearch } from '../../../data/adminSearch'

const MIN_RECORD_TERM = 2
const DEBOUNCE_MS = 220

/**
 * The admin-wide search: screens and tabs instantly, records after a short debounce.
 *
 * Mounted once in AdminLayout, so it is available on every /admin/* page and survives navigation.
 * Ctrl/Cmd+K opens it from anywhere in the admin area; the trigger is a real button for anyone who
 * never uses the shortcut.
 */
export default function AdminSearch() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const optionRefs = useRef([])
  const navigate = useNavigate()
  const { user } = useAuth()
  const adminRowQuery = useOwnAdminRowQuery(user?.id)
  const holidaysEnabled = useHolidayFlag()
  const analyticsEnabled = useAnalyticsFlag()

  // The same visibility the dashboard applies. Searching must not reveal a screen the admin cannot
  // open, and a flag being off should remove its tabs from search along with the tile.
  const destinations = useMemo(() => {
    const sections = visibleAdminSections({
      isOwner: Boolean(adminRowQuery.data?.is_owner),
      flags: { holidays: holidaysEnabled, analytics: analyticsEnabled },
    })
    return buildAdminDestinations(sections)
  }, [adminRowQuery.data?.is_owner, holidaysEnabled, analyticsEnabled])

  const matched = useMemo(() => searchDestinations(destinations, query, 6), [destinations, query])
  const term = query.trim()

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setRecords([])
    setError('')
    setActive(0)
  }, [])

  const go = useCallback(
    (item) => {
      if (!item) return
      navigate(item.href)
      close()
    },
    [navigate, close],
  )

  // Ctrl/Cmd+K opens, Escape closes. Listening on the document rather than a wrapper is what makes
  // the shortcut work while the caret is in an admin form field.
  useEffect(() => {
    function onKeyDown(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((current) => !current)
        return
      }
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setRecords([])
    setError('')
    setActive(0)
    inputRef.current?.focus()
  }, [open])

  // Records are a server read, so they wait for a pause in typing and are cancelled when the term
  // changes. Screens above are filtered locally on every keystroke and never wait for this.
  useEffect(() => {
    if (!open || term.length < MIN_RECORD_TERM) {
      setRecords([])
      setLoading(false)
      setError('')
      return
    }

    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = setTimeout(async () => {
      try {
        const results = await fetchAdminSearch(term, { signal: controller.signal })
        setRecords(results)
      } catch (err) {
        if (err.name === 'AbortError') return
        setRecords([])
        setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, term])

  const items = useMemo(
    () => [
      ...matched,
      ...records.map((result) => ({ ...result, kind: 'record' })),
    ],
    [matched, records],
  )
  const destinationCount = matched.length

  useEffect(() => {
    setActive(0)
  }, [query, records])

  useEffect(() => {
    optionRefs.current[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function onInputKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => (items.length === 0 ? 0 : (current + 1) % items.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => (items.length === 0 ? 0 : (current - 1 + items.length) % items.length))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      go(items[active])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  function optionProps(index, item) {
    const selected = index === active
    return {
      ref: (element) => {
        optionRefs.current[index] = element
      },
      type: 'button',
      role: 'option',
      'aria-selected': selected,
      onMouseEnter: () => setActive(index),
      onClick: () => go(item),
      className: [
        'flex w-full items-start gap-3 rounded-md px-3 py-2 text-left transition-colors',
        selected ? 'bg-surface-low text-ink-900' : 'text-ink hover:bg-surface-low',
      ].join(' '),
    }
  }

  function optionBody(item) {
    return (
      <>
        <span className="material-symbols-outlined mt-0.5 text-lg text-ink-muted" aria-hidden="true">
          {item.icon || 'search'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{item.label ?? item.title}</span>
          <span className="block truncate text-sm text-ink-muted">{item.description ?? item.subtitle}</span>
        </span>
        <span className="mt-0.5 shrink-0 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
          {item.group}
        </span>
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search admin"
        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-sm text-ink-muted transition-colors hover:text-ink-900 sm:min-w-[210px]"
      >
        <span className="material-symbols-outlined text-lg" aria-hidden="true">
          search
        </span>
        <span className="hidden flex-1 text-left sm:inline">Search admin</span>
        <kbd className="hidden rounded border border-hairline bg-surface-low px-1.5 py-0.5 text-[11px] font-semibold sm:inline">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[10vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search admin"
            className="w-full max-w-2xl overflow-hidden rounded-xl border border-hairline bg-surface shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-hairline px-4">
              <span className="material-symbols-outlined text-xl text-ink-muted" aria-hidden="true">
                search
              </span>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="Search screens, people, orders, articles…"
                aria-label="Search admin"
                aria-controls="admin-search-results"
                role="combobox"
                aria-expanded="true"
                aria-autocomplete="list"
                className="min-h-14 flex-1 bg-transparent text-base text-ink-900 outline-none placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={close}
                aria-label="Close search"
                className="rounded p-1 text-ink-muted transition-colors hover:text-ink-900"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div id="admin-search-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
              {destinationCount > 0 && (
                <>
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                    Screens
                  </p>
                  {matched.map((item, index) => (
                    <button key={item.id} {...optionProps(index, item)}>
                      {optionBody(item)}
                    </button>
                  ))}
                </>
              )}

              {term.length >= MIN_RECORD_TERM && (
                <>
                  <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                    Records
                  </p>
                  {loading && records.length === 0 && (
                    <p className="px-3 py-3 text-sm text-ink-muted">Searching…</p>
                  )}
                  {error && <p className="px-3 py-3 text-sm text-danger">{error}</p>}
                  {!loading && !error && records.length === 0 && (
                    <p className="px-3 py-3 text-sm text-ink-muted">No records match that.</p>
                  )}
                  {records.map((item, recordIndex) => {
                    const index = destinationCount + recordIndex
                    return (
                      <button key={item.id} {...optionProps(index, item)}>
                        {optionBody(item)}
                      </button>
                    )
                  })}
                </>
              )}

              {term.length === 0 && (
                <p className="px-3 py-6 text-sm text-ink-muted">
                  Jump to a screen, or type at least two characters to search records. Try “receipts”,
                  “matric”, “calendar” or “broadcast”.
                </p>
              )}

              {term.length > 0 && destinationCount === 0 && term.length < MIN_RECORD_TERM && (
                <p className="px-3 py-3 text-sm text-ink-muted">Keep typing to search records.</p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2 text-[11px] text-ink-muted">
              <span>↑ ↓ to move · Enter to open · Esc to close</span>
              <span>{items.length} result{items.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
