import { Link, useParams } from 'react-router-dom'
import ImageReveal from '../../../components/ui/ImageReveal'
import Reveal from '../../../components/ui/Reveal'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import { SkeletonText } from '../../../components/ui/Skeleton'
import ReportProblem from '../../../components/ReportProblem'
import RichBody from '../../../components/content/RichBody'
import { ContentLook } from '../../../components/content/ContentCards'
import StoryGate from '../../../components/stories/StoryGate'
import ShareRow from '../../../components/stories/ShareRow'
import Engagement from '../../../components/stories/Engagement'
import { storyDate } from '../../../components/stories/storyFormat'
import { usePostQuery } from '../../../data/blog'
import { usePageLook } from '../../../data/contentLooks'
import { readingMinutes, richTextPlain } from '../../../lib/richText'
import { metaDescription, useDocumentMeta } from '../../../lib/useDocumentMeta'

function Meta({ post }) {
  useDocumentMeta({
    title: post.title,
    description: metaDescription(post.summary || richTextPlain(post.body)),
    path: `/blog/${post.slug}`,
    image: post.cover_url || undefined,
    type: 'article',
  })
  return null
}

function Article() {
  const { slug } = useParams()
  const query = usePostQuery(slug)
  const { theme } = usePageLook('blog')
  const post = query.data

  if (query.isError) return <div className="mx-auto max-w-[720px] px-5 py-12"><ErrorState message="Couldn't load this post." onRetry={query.refetch} /></div>
  if (query.isLoading) return <div className="mx-auto max-w-[720px] px-5 py-12"><SkeletonText lines={8} /></div>
  if (!post) {
    return (
      <div className="mx-auto max-w-[720px] px-5 py-12">
        <EmptyState icon="article" title="We could not find that post" action={{ label: 'All posts', to: '/blog' }} />
      </div>
    )
  }

  return (
    <ContentLook theme={theme} className="pb-16 pt-8">
      <Meta post={post} />
      <div className="mx-auto max-w-[960px] px-5 sm:px-6">
        {post.status !== 'published' && (
          <p className="mb-4 rounded-md bg-orange-100 px-4 py-2 text-sm font-semibold text-orange-600">
            Preview: this post is {post.status} and is not public.
          </p>
        )}
        <Link to="/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900 transition-colors hover:text-brand">
          <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>
          Back to Blog
        </Link>

        <p className="mt-6 flex flex-wrap justify-between gap-2 text-xs font-bold uppercase tracking-[.05em] text-orange-600 dark:text-orange-500">
          <span>{['The NAMMES Blog', ...post.tags].join(' · ')}</span>
          <span>{readingMinutes(post.body)} min read</span>
        </p>
        <Reveal>
          <h1 className="mt-4 break-words border-y-4 border-brand py-5 text-center text-4xl font-bold leading-[1.1] text-ink-900 sm:text-6xl">
            {post.title}
          </h1>
        </Reveal>
        {post.summary && (
          <div className="mt-8 grid grid-cols-[2.75rem_1fr] gap-4 sm:grid-cols-[4rem_1fr] sm:gap-6">
            <span aria-hidden="true" className="size-11 rounded-lg bg-orange-500 sm:size-16" />
            <p className="text-lg font-semibold leading-relaxed text-ink-900 sm:text-xl">{post.summary}</p>
          </div>
        )}

        <Reveal delay={0.12}>
          <article className={`mt-8 flow-root ${post.cover_url ? '' : 'mx-auto max-w-[720px]'}`}>
            {post.cover_url && (
              <figure className="mb-6 rounded-lg border border-hairline bg-surface p-3 shadow-md lg:float-right lg:ml-9 lg:w-[46%]">
                <div className="overflow-hidden rounded-md">
                  <ImageReveal src={post.cover_url} alt="" decoding="async" className="h-auto max-h-[68vh] w-full object-cover" />
                </div>
              </figure>
            )}
            <RichBody text={post.body} flow boxedQuotes />
          </article>
        </Reveal>

        <p className="mt-8 text-xs font-semibold uppercase tracking-[.05em] text-ink-muted">
          {[post.author_name && `By ${post.author_name}`, storyDate(post.published_at)].filter(Boolean).join(' · ')}
        </p>
        {post.status === 'published' && (
          <Reveal>
            <div className="mt-6 border-t border-hairline pt-6">
              <ShareRow title={post.title} path={`/blog/${post.slug}`} />
              <Engagement type="blog" id={post.id} />
              <div className="mt-6"><ReportProblem title={post.title} /></div>
            </div>
          </Reveal>
        )}
      </div>
    </ContentLook>
  )
}

export default function BlogPost() {
  return (
    <StoryGate flag="blog" title="Blog">
      <Article />
    </StoryGate>
  )
}
