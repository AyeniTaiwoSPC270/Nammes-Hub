import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Badge from '../../../components/ui/Badge'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import Reveal from '../../../components/ui/Reveal'
import StoryGate from '../../../components/stories/StoryGate'
import PostEditor from '../components/PostEditor'
import { deletePost, savePost, useIsBlogWriterQuery, useManagedPostsQuery } from '../../../data/blog'
import { useAuth } from '../../../lib/AuthContext'
import { useToast } from '../../../lib/ToastContext'

const EDITABLE = ['draft', 'rejected']

function Desk({ userId }) {
  const query = useManagedPostsQuery(userId)
  const client = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState(null) // null = list, {} = new post, row = that post

  async function save(row, status, message) {
    await savePost({ ...row, status }, { id: editing?.id })
    await client.invalidateQueries({ queryKey: ['blog_posts'] })
    toast.success(message)
    setEditing(null)
  }

  if (editing) {
    return (
      <PostEditor
        post={editing.id ? editing : null}
        onCancel={() => setEditing(null)}
        actions={[
          { label: 'Save draft', variant: 'secondary', run: (row) => save(row, 'draft', 'Draft saved.') },
          { label: 'Send for approval', variant: 'primary', run: (row) => save(row, 'submitted', 'Sent to the admins.') },
        ]}
      />
    )
  }

  if (query.isError) return <ErrorState message="Couldn't load your posts." onRetry={query.refetch} />

  return (
    <>
      <Button onClick={() => setEditing({})}>New post</Button>
      <ul className="mt-5 flex flex-col gap-3">
        {(query.data ?? []).map((post) => (
          <li key={post.id} className="rounded-md border border-hairline bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-ink-900">{post.title}</span>
              <Badge tone={post.status === 'published' ? 'updated' : 'neutral'}>{post.status}</Badge>
            </div>
            {post.reject_reason && <p className="mt-1 text-sm text-danger">Sent back: {post.reject_reason}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <Link to={`/blog/${post.slug}`} className="text-sm font-semibold text-brand-orange hover:underline">View</Link>
              {EDITABLE.includes(post.status) && (
                <>
                  <button type="button" className="text-sm font-semibold text-ink-900" onClick={() => setEditing(post)}>Edit</button>
                  <button
                    type="button"
                    className="text-sm font-semibold text-danger"
                    onClick={async () => {
                      if (!window.confirm(`Delete “${post.title}”?`)) return
                      try {
                        await deletePost(post.id)
                        client.invalidateQueries({ queryKey: ['blog_posts'] })
                      } catch (error) {
                        toast.error(error.message)
                      }
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Writer() {
  const { user, loading } = useAuth()
  const writer = useIsBlogWriterQuery(user?.id)
  if (loading || (user && writer.isLoading)) return null
  if (!user) return <EmptyState icon="lock" title="Sign in to write" action={{ label: 'Sign in', to: '/login' }} />
  if (!writer.data) {
    return <EmptyState icon="lock" title="Writing is by invitation" description="Ask an admin to invite you as a blog writer." />
  }
  return <Desk userId={user.id} />
}

export default function BlogWrite() {
  return (
    <StoryGate flag="blog" title="Blog">
      <Reveal>
        <div className="mx-auto max-w-[800px] px-5 py-10 sm:px-6">
          <Link to="/blog" className="text-sm font-semibold text-brand-orange hover:underline">Back to Blog</Link>
          <h1 className="mb-6 mt-3 text-3xl font-bold text-ink-900">Your posts</h1>
          <Writer />
        </div>
      </Reveal>
    </StoryGate>
  )
}
