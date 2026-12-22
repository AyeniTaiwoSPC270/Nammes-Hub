import { useParams } from 'react-router-dom'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import { SkeletonText } from '../../../components/ui/Skeleton'
import ReportProblem from '../../../components/ReportProblem'
import ArticleHero from '../../../components/content/ArticleHero'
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
    <div className="mx-auto max-w-[1200px] px-5 pb-16 pt-8 sm:px-6">
      <Meta post={post} />
      <ContentLook theme={theme}>
        {post.status !== 'published' && (
          <p className="mx-auto mb-4 max-w-[720px] rounded-md bg-orange-100 px-4 py-2 text-sm font-semibold text-orange-600">
            Preview: this post is {post.status} and is not public.
          </p>
        )}
        <ArticleHero
          back={{ to: '/blog', label: 'Back to Blog' }}
          eyebrow={post.tags[0]}
          title={post.title}
          summary={post.summary}
          date={storyDate(post.published_at)}
          minutes={readingMinutes(post.body)}
          meta={post.author_name ? [`By ${post.author_name}`] : []}
        />
        <article className="mx-auto mt-8 max-w-[720px]">
          <RichBody text={post.body} cover={post.cover_url || null} />
          {post.status === 'published' && (
            <>
              <div className="mt-10"><ShareRow title={post.title} path={`/blog/${post.slug}`} /></div>
              <Engagement type="blog" id={post.id} />
              <div className="mt-6"><ReportProblem title={post.title} /></div>
            </>
          )}
        </article>
      </ContentLook>
    </div>
  )
}

export default function BlogPost() {
  return (
    <StoryGate flag="blog" title="Blog">
      <Article />
    </StoryGate>
  )
}
