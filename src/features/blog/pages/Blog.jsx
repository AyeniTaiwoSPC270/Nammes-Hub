import { useState } from 'react'
import { Link } from 'react-router-dom'
import PageBanner from '../../../components/PageBanner'
import Reveal from '../../../components/ui/Reveal'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import { SkeletonCard } from '../../../components/ui/Skeleton'
import { ContentFeed, StoryCard, staggerDelay } from '../../../components/content/ContentCards'
import StoryGate from '../../../components/stories/StoryGate'
import FollowButton from '../../../components/stories/FollowButton'
import { storyDate } from '../../../components/stories/storyFormat'
import { useIsBlogWriterQuery, usePublishedPostsQuery } from '../../../data/blog'
import { usePageBanner } from '../../../data/pageBanners'
import { usePageLook } from '../../../data/contentLooks'
import { useAuth } from '../../../lib/AuthContext'
import { useDocumentMeta } from '../../../lib/useDocumentMeta'

const chip = (active) =>
  `rounded-full px-4 py-2 text-sm font-semibold ${active ? 'bg-brand text-white' : 'bg-surface text-ink-muted ring-1 ring-hairline hover:text-ink-900'}`

function PostList() {
  const banner = usePageBanner('blog')
  const { theme } = usePageLook('blog')
  const query = usePublishedPostsQuery()
  const { user } = useAuth()
  const isWriter = useIsBlogWriterQuery(user?.id).data
  const [tag, setTag] = useState('')
  const rows = query.data ?? []
  const tags = [...new Set(rows.flatMap((row) => row.tags))].sort()
  const shown = tag ? rows.filter((row) => row.tags.includes(tag)) : rows

  useDocumentMeta({ title: 'Blog', description: 'Stories, advice and reflections from the department.', path: '/blog' })

  return (
    <>
      <PageBanner
        images={banner?.image_urls}
        title={banner?.title ?? 'Blog'}
        subtitle={banner?.subtitle ?? 'Stories, advice and reflections from the department.'}
      />
      <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {tags.length > 0 && (
              <>
                <button type="button" className={chip(!tag)} onClick={() => setTag('')}>All</button>
                {tags.map((name) => (
                  <button key={name} type="button" className={chip(tag === name)} onClick={() => setTag(name)}>{name}</button>
                ))}
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <FollowButton channel="blog" />
            {isWriter && (
              <Link to="/blog/write" className="rounded-md bg-green-900 px-4 py-2 text-sm font-bold text-white no-underline hover:opacity-90">
                Write a post
              </Link>
            )}
          </div>
        </div>

        {query.isError && !query.data ? (
          <ErrorState message="Couldn't load the blog right now." onRetry={query.refetch} />
        ) : query.isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <SkeletonCard key={i} imageVariant="cover" />)}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState icon="article" title="No posts yet" />
        ) : (
          <ContentFeed theme={theme}>
            {shown.map((row, i) => (
              <Reveal key={row.id} delay={staggerDelay(theme, i)}>
                <StoryCard
                  to={`/blog/${row.slug}`}
                  theme={theme}
                  image={row.cover_url}
                  eyebrow={row.tags[0]}
                  title={row.title}
                  excerpt={row.summary}
                  meta={[row.author_name, storyDate(row.published_at)].filter(Boolean).join(' · ')}
                />
              </Reveal>
            ))}
          </ContentFeed>
        )}
      </div>
    </>
  )
}

export default function Blog() {
  return (
    <StoryGate flag="blog" title="Blog">
      <PostList />
    </StoryGate>
  )
}
