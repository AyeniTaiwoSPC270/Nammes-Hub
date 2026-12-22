import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button'
import { useCheers, useCommentMutations, useCommentsQuery } from '../../data/storyCommunity'
import { useOwnAdminRowQuery } from '../../data/admins'
import { useAuth } from '../../lib/AuthContext'
import { useToast } from '../../lib/ToastContext'
import { storyDate } from './storyFormat'
import { LIMITS } from '../../../api/_lib/storyRules.js'

/** Cheers and comments under a spotlight or a post. Reading is open; adding needs an account. */
export default function Engagement({ type, id }) {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = Boolean(useOwnAdminRowQuery(user?.id).data)
  const cheers = useCheers(type, id, user?.id)
  const comments = useCommentsQuery(type, id, user?.id)
  const { add, remove, setHidden } = useCommentMutations(type, id)
  const [body, setBody] = useState('')
  const fail = (error) => toast.error(error.message)

  function submit(event) {
    event.preventDefault()
    if (!body.trim()) return
    add.mutate(body.trim(), { onSuccess: () => setBody(''), onError: fail })
  }

  return (
    <section className="mt-10 border-t border-hairline pt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={cheers.cheered ? 'accent' : 'secondary'}
          size="sm"
          aria-pressed={cheers.cheered}
          disabled={!user || cheers.toggle.isPending}
          onClick={() => cheers.toggle.mutate(undefined, { onError: fail })}
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">celebration</span>
          Cheer {cheers.count > 0 ? cheers.count : ''}
        </Button>
        {!user && (
          <Link to="/login" className="text-sm font-semibold text-brand-orange hover:underline">
            Sign in to cheer or comment
          </Link>
        )}
      </div>

      <h2 className="mt-6 text-xl font-bold text-ink-900">Comments</h2>
      {user && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-2">
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={LIMITS.comment}
            rows={3}
            aria-label="Your comment"
            placeholder="Say something kind or useful"
            className="rounded-md border border-hairline bg-surface p-3 text-base text-ink focus:border-brand focus:outline-none"
          />
          <Button type="submit" size="sm" className="self-start" loading={add.isPending} disabled={!body.trim()}>
            Post comment
          </Button>
        </form>
      )}

      {comments.isError && <p className="mt-3 text-sm text-danger">Comments could not be loaded.</p>}
      {comments.data?.length === 0 && <p className="mt-3 text-sm text-ink-muted">No comments yet.</p>}
      <ul className="mt-3 flex flex-col gap-3">
        {(comments.data ?? []).map((comment) => (
          <li key={comment.id} className="rounded-md border border-hairline bg-surface p-3">
            <p className="text-xs font-semibold text-ink-muted">
              {comment.author_name} · {storyDate(comment.created_at)}
              {comment.hidden && ' · Hidden by an admin'}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink">{comment.body}</p>
            {(comment.mine || isAdmin) && (
              <div className="mt-2 flex gap-3 text-xs font-semibold">
                {isAdmin && (
                  <button
                    type="button"
                    className="text-ink-muted hover:text-ink-900"
                    onClick={() => setHidden.mutate({ commentId: comment.id, hidden: !comment.hidden }, { onError: fail })}
                  >
                    {comment.hidden ? 'Unhide' : 'Hide'}
                  </button>
                )}
                <button
                  type="button"
                  className="text-danger"
                  onClick={() => window.confirm('Delete this comment?') && remove.mutate(comment.id, { onError: fail })}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
