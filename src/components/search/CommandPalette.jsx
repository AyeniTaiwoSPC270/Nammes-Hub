import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MIN_SEARCH_TERM, usePublicSearch } from '../../data/publicSearch'
import { useBodyScrollLock } from '../../lib/useBodyScrollLock'

// Always available, in this order: the three answers people ask for most, then the way to complain
// about a result that was not one.
const COMMANDS = [
  { id: 'go-timetable', label: 'Go to timetable', href: '/timetable', icon: 'calendar_month', group: 'Go to' },
  { id: 'go-cgpa', label: 'Open CGPA calculator', href: '/cgpa', icon: 'school', group: 'Go to' },
  { id: 'go-account', label: 'Open my account', href: '/account', icon: 'person', group: 'Go to' },
  { id: 'report', label: 'Report a problem', href: '/contact', icon: 'flag', group: 'Go to' },
]

// Server order is the group order; this only decides how the headings are stacked.
const GROUP_ORDER = ['outlines', 'news', 'events', 'resources', 'opportunities']

function matches(text, term) {
  return String(text ?? '').toLowerCase().includes(term)
}

/**
 * The site-wide palette: type two characters and get out of here with an outline, an article, an
 * event, a resource or an opportunity — plus four commands that are always there.
 *
 * A plain dialog, not a UI kit: the whole feature is one input, one list and a keydown handler, and
 * a dependency for that would be a second palette implementation to keep in step with the admin one.
 */
export default function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const optionRefs = useRef([])
  const navigate = useNavigate()
  const term = query.trim().toLowerCase()
  const { data, isFetching, error } = usePublicSearch(query)

  useBodyScrollLock(open)

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActive(0)
      return
    }
    inputRef.current?.focus()
  }, [open])

  const commands = useMemo(
    () => COMMANDS.filter((command) => term.length === 0 || matches(command.label, term)),
    [term],
  )

  const groups = useMemo(() => {
    const source = data?.groups ?? {}
    return GROUP_ORDER.filter((id) => source[id]?.length).map((id) => ({ id, items: source[id] }))
  }, [data])

  const items = useMemo(
    () => [...commands, ...groups.flatMap((group) => group.items)],
    [commands, groups],
  )

  useEffect(() => {
    setActive(0)
  }, [query, data])

  useEffect(() => {
    optionRefs.current[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function go(item) {
    if (!item) return
    navigate(item.href)
    onClose()
  }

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
      onClose()
    }
  }

  if (!open) return null

  const showResults = term.length >= MIN_SEARCH_TERM
  const count = groups.reduce((total, group) => total + group.items.length, 0)
  let index = commands.length

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[10vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the Hub"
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
            placeholder="Search outlines, news, events, resources…"
            aria-label="Search the Hub"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            className="min-h-14 flex-1 bg-transparent text-base text-ink-900 outline-none placeholder:text-ink-muted"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-ink-muted transition-colors hover:text-ink-900"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div id="command-palette-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
          {commands.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                {term ? 'Commands' : 'Try one of these'}
              </p>
              {commands.map((item, commandIndex) => (
                <button
                  key={item.id}
                  ref={(element) => {
                    optionRefs.current[commandIndex] = element
                  }}
                  type="button"
                  role="option"
                  aria-selected={commandIndex === active}
                  onMouseEnter={() => setActive(commandIndex)}
                  onClick={() => go(item)}
                  className={[
                    'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors',
                    commandIndex === active ? 'bg-surface-low text-ink-900' : 'text-ink hover:bg-surface-low',
                  ].join(' ')}
                >
                  <span className="material-symbols-outlined text-lg text-ink-muted" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="font-semibold">{item.label}</span>
                </button>
              ))}
            </>
          )}

          {showResults &&
            groups.map((group) => (
              <div key={group.id}>
                <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[.05em] text-ink-muted">
                  {group.items[0].group}
                </p>
                {group.items.map((item) => {
                  const itemIndex = index
                  index += 1
                  return (
                    <button
                      key={item.id}
                      ref={(element) => {
                        optionRefs.current[itemIndex] = element
                      }}
                      type="button"
                      role="option"
                      aria-selected={itemIndex === active}
                      onMouseEnter={() => setActive(itemIndex)}
                      onClick={() => go(item)}
                      className={[
                        'flex w-full items-start gap-3 rounded-md px-3 py-2 text-left transition-colors',
                        itemIndex === active ? 'bg-surface-low text-ink-900' : 'text-ink hover:bg-surface-low',
                      ].join(' ')}
                    >
                      <span className="material-symbols-outlined mt-0.5 text-lg text-ink-muted" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{item.title}</span>
                        {item.subtitle && (
                          <span className="block truncate text-sm text-ink-muted">{item.subtitle}</span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}

          {showResults && isFetching && count === 0 && (
            <p className="px-3 py-3 text-sm text-ink-muted">Searching…</p>
          )}
          {showResults && error && <p className="px-3 py-3 text-sm text-danger">{error.message}</p>}
          {showResults && !isFetching && !error && count === 0 && (
            <p className="px-3 py-3 text-sm text-ink-muted">
              Nothing found for “{query.trim()}”.{' '}
              <button type="button" onClick={() => go({ href: '/contact' })} className="font-semibold text-brand-orange">
                Report a problem
              </button>
            </p>
          )}
          {!showResults && term.length > 0 && (
            <p className="px-3 py-3 text-sm text-ink-muted">Keep typing to search the catalogue.</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-hairline px-4 py-2 text-[11px] text-ink-muted">
          <span>↑ ↓ to move · Enter to open · Esc to close</span>
          {/* The live region is the count: a screen reader user hears results arrive without the
              list itself having to be re-announced on every keystroke. */}
          <span aria-live="polite">{count} result{count === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  )
}
