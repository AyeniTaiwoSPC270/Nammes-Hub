import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Badge from '../../../components/ui/Badge'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import SocialCardButton from '../components/SocialCardButton'
import PostEditor from '../../blog/components/PostEditor'
import { deletePost, savePost, useManagedPostsQuery } from '../../../data/blog'
import { useToast } from '../../../lib/ToastContext'

export default function AdminBlogPosts() {
  const query = useManagedPostsQuery()
  const client = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState(null)
  const rows = query.data ?? []
  const refresh = () => client.invalidateQueries({ queryKey: ['blog_posts'] })

  async function save(row, extra, message) {
    await savePost({ ...row, ...extra }, { id: editing?.id })
    await refresh()
    toast.success(message)
    setEditing(null)
  }

  async function act(run) {
    try {
      await run()
      refresh()
    } catch (error) {
      toast.error(error.message)
    }
  }

  function sendBack(post) {
    const reason = window.prompt('What should the writer change?')
    if (reason === null) return
    act(() => savePost({ status: 'rejected', reject_reason: reason.trim().slice(0, 500) }, { id: post.id }))
  }

  if (editing) {
    const live = editing.status === 'published'
    return (
      <div className="max-w-[800px]">
        <PostEditor
          post={editing.id ? editing : null}
          onCancel={() => setEditing(null)}
          actions={[
            { label: live ? 'Save changes' : 'Publish', variant: 'primary', run: (row) => save(row, { status: 'published', reject_reason: '' }, 'Published.') },
            { label: live ? 'Unpublish to draft' : 'Save draft', variant: 'secondary', run: (row) => save(row, { status: 'draft' }, 'Saved.') },
            ...(live ? [{ label: 'Archive', variant: 'ghost', run: (row) => save(row, { status: 'archived' }, 'Archived.') }] : []),
          ]}
        />
      </div>
    )
  }

  if (query.isError && !query.data) return <ErrorState message="Couldn't load posts." onRetry={query.refetch} />

  // Waiting posts first: they are the reason an admin opens this screen.
  const sorted = [...rows].sort((a, b) => Number(b.status === 'submitted') - Number(a.status === 'submitted'))

  return (
    <>
      <Button onClick={() => setEditing({})}>New post</Button>
      {!query.isLoading && rows.length === 0 && <EmptyState className="mt-5" icon="article" title="No posts yet" />}
      <ul className="mt-5 flex flex-col gap-3">
        {sorted.map((post) => (
          <li key={post.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-surface p-4">
            <div>
              <p className="font-bold text-ink-900">{post.title}</p>
              <p className="text-sm text-ink-muted">{post.author_name || 'No writer named'}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={post.status === 'submitted' ? 'new' : post.status === 'published' ? 'updated' : 'neutral'}>{post.status}</Badge>
              <Link to={`/blog/${post.slug}`} className="text-sm font-semibold text-brand-orange hover:underline">
                {post.status === 'published' ? 'View' : 'Preview'}
              </Link>
              {post.status === 'submitted' && (
                <>
                  <button type="button" className="text-sm font-semibold text-brand" onClick={() => act(() => savePost({ status: 'published' }, { id: post.id }))}>Approve</button>
                  <button type="button" className="text-sm font-semibold text-ink-muted" onClick={() => sendBack(post)}>Send back</button>
                </>
              )}
              <SocialCardButton type="blog" row={post} />
              <button type="button" className="text-sm font-semibold text-ink-900" onClick={() => setEditing(post)}>Edit</button>
              <button
                type="button"
                className="text-sm font-semibold text-danger"
                onClick={() => window.confirm(`Delete “${post.title}”?`) && act(() => deletePost(post.id))}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
