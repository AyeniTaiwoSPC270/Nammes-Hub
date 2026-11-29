import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '../ui/Button'
import { useAuth } from '../../lib/AuthContext'
import {
  useAddCommentMutation,
  useDeleteCommentMutation,
  useMatchCommentsQuery,
} from '../../data/hodComments'

// A comment has an author, so it needs an account. The vote and the prediction card deliberately do not:
// one tap from a WhatsApp link is the whole point there, while a comment that cannot be attributed cannot
// be moderated.

function when(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  }).format(date)
}

export default function MatchComments({ matchId }) {
  const { user } = useAuth()
  const location = useLocation()
  const query = useMatchCommentsQuery(matchId)
  const addMutation = useAddCommentMutation()
  const deleteMutation = useDeleteCommentMutation()
  const [body, setBody] = useState('')
  const [error, setError] = useState('')

  const comments = query.data ?? []

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await addMutation.mutateAsync({ matchId, body })
      setBody('')
    } catch (submitError) {
      setError(submitError.message)
    }
  }

  return (
    <section>
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 className="text-2xl font-bold text-ink-900">Comments</h2>
        <span className="font-mono text-xs text-ink-muted">{comments.length}</span>
      </div>

      {user ? (
        <form onSubmit={submit} className="rounded-lg border border-hairline bg-surface p-4 shadow-sm">
          <label htmlFor="hod-comment" className="text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
            Add a comment
          </label>
          <textarea
            id="hod-comment"
            value={body}
            maxLength={500}
            rows={3}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Say something about the match…"
            className="mt-1 w-full resize-y rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">{body.length}/500</span>
            <Button type="submit" size="sm" loading={addMutation.isPending} disabled={body.trim().length === 0}>
              Post
            </Button>
          </div>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        </form>
      ) : (
        <div className="rounded-lg border border-hairline bg-surface-low px-4 py-5 text-sm text-ink-muted">
          <p className="font-semibold text-ink-900">Sign in to join the conversation.</p>
          <p className="mt-1">
            Comments are written by students, so they need an account. The score, the lineups and the vote
            are open to everyone.
          </p>
          <Link
            to="/login"
            state={{ from: location }}
            className="mt-3 inline-flex min-h-9 items-center gap-1 rounded-md bg-brand px-3 text-sm font-semibold text-white no-underline"
          >
            Sign in
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              login
            </span>
          </Link>
        </div>
      )}

      {query.isLoading ? (
        <p className="mt-4 text-sm text-ink-muted">Loading comments…</p>
      ) : query.isError ? (
        <p className="mt-4 text-sm text-ink-muted">Comments could not be loaded.</p>
      ) : comments.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">No comments yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {comments.map((comment) => (
            <li key={comment.id} className="rounded-lg border border-hairline bg-surface px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink-900">
                  {comment.author_name}
                  {comment.mine && (
                    <span className="ml-1.5 font-mono text-[10px] uppercase tracking-[.05em] text-ink-muted">you</span>
                  )}
                </span>
                <span className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
                  {when(comment.created_at)}
                  {comment.mine && (
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(comment.id)}
                      className="font-sans text-xs font-semibold text-danger hover:underline"
                    >
                      Delete
                    </button>
                  )}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-ink">{comment.body}</p>
              {comment.hidden && (
                <p className="mt-1 text-xs font-semibold text-danger">
                  Hidden by the organisers — only you can see this.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
