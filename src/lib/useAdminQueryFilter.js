import { useSearchParams } from 'react-router-dom'

/**
 * A search box whose value lives in `?q=`, so the admin palette can open a list already filtered to
 * the row that was clicked.
 *
 * The other params (`tab`, `filter`, `status`) are preserved: a result for a news article must not
 * knock the page off its Content tab, and a receipt queue link must keep its status.
 */
export function useAdminQueryFilter() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''

  function setQuery(value) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('q', value)
    else next.delete('q')
    setSearchParams(next, { replace: true })
  }

  return [query, setQuery]
}

/** Case-insensitive "every word appears in this row's text" test. */
export function matchesAdminQuery(query, values) {
  const words = String(query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return true
  const haystack = values
    .flat()
    .filter((value) => value != null)
    .join(' ')
    .toLowerCase()
  return words.every((word) => haystack.includes(word))
}
