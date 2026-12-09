// One place that turns a thrown Supabase/PostgREST/network error into a sentence a student can act on.
// The QueryClient calls this for every mutation that did not handle its own failure, so a screen that
// forgot an onError still says something true instead of failing silently.

const STATUS_MESSAGES = {
  400: 'That request was not accepted. Check the form and try again.',
  401: 'Your session has expired. Sign in again to continue.',
  403: 'You do not have permission to do that.',
  404: 'That item no longer exists — it may have been removed.',
  409: 'That conflicts with something already saved. Refresh and try again.',
  429: 'Too many attempts. Wait a minute, then try again.',
  500: 'The server ran into a problem. Try again in a moment.',
  502: 'The server is not responding. Try again in a moment.',
  503: 'The service is briefly unavailable. Try again in a moment.',
}

const CODE_MESSAGES = {
  23505: 'That already exists — try a different name or value.',
  23503: 'Something else still uses this, so it cannot be removed yet.',
  23502: 'A required field was left empty.',
  42501: 'You do not have permission to do that.',
  PGRST116: 'That item no longer exists — it may have been removed.',
}

const GENERIC = "That didn't work. Try again in a moment."

// Supabase puts the useful detail in `message`, but a raw PostgREST body ("duplicate key value
// violates unique constraint \"...\"") is not a sentence for a reader. Anything that smells like SQL
// or a protocol error is replaced with the mapped sentence below instead of being shown.
const TECHNICAL = /PGRST|violates|duplicate key|syntax error|column .* does not exist|relation .* does not exist|null value in column|row-level security|JSON object requested|Failed to fetch|NetworkError|Load failed/i

function statusOf(err) {
  const raw = err?.status ?? err?.statusCode ?? err?.cause?.status
  const status = Number(raw)
  return Number.isFinite(status) ? status : null
}

function codeOf(err) {
  // PostgREST sets `code`; a wrapped handler may put it on `cause`.
  return err?.code ?? err?.cause?.code ?? null
}

export function friendlyError(err) {
  const code = codeOf(err)
  if (code && CODE_MESSAGES[code]) return CODE_MESSAGES[code]

  const status = statusOf(err)
  if (status && STATUS_MESSAGES[status]) return STATUS_MESSAGES[status]

  const message = typeof err === 'string' ? err : err?.message
  if (message && typeof message === 'string') {
    // A network failure is the one raw message worth translating rather than hiding.
    if (/Failed to fetch|NetworkError|Load failed|network request failed/i.test(message)) {
      return 'You seem to be offline. Check your connection and try again.'
    }
    if (!TECHNICAL.test(message) && message.trim().length > 0 && message.length <= 160) {
      return message.trim()
    }
  }

  return GENERIC
}

// queryClient.js is module-level and has no React tree, so the toast implementation is registered
// once by ToastProvider. Until then a failure simply has no visible reporter, which is the same
// behaviour the app had before this existed.
let reporter = null

export function registerErrorReporter(fn) {
  reporter = typeof fn === 'function' ? fn : null
}

export function reportMutationError(err) {
  // The full error stays in the dev console; tests run in the same bundle and do not need it.
  // eslint-disable-next-line no-console
  if (import.meta.env?.DEV && import.meta.env?.MODE !== 'test') console.error('Mutation failed:', err)
  if (reporter) reporter(friendlyError(err))
}

export { GENERIC as GENERIC_ERROR_MESSAGE }
