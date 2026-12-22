import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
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
import { kindLabel, storyDate } from '../../../components/stories/storyFormat'
import { useSpotlightQuery } from '../../../data/spotlights'
import { usePageLook } from '../../../data/contentLooks'
import { supabase } from '../../../lib/supabaseClient'
import { metaDescription, useDocumentMeta } from '../../../lib/useDocumentMeta'
import { LINK_TYPES } from '../../../../api/_lib/storyRules.js'

function RelatedPost({ id }) {
  const { data } = useQuery({
    queryKey: ['blog_posts', 'related', id],
    queryFn: async () => {
      const { data: row, error } = await supabase.from('blog_posts').select('slug, title').eq('id', id).eq('status', 'published').maybeSingle()
      if (error) throw error
      return row
    },
  })
  if (!data) return null
  return (
    <p className="mt-6 text-sm">
      Read more on the blog:{' '}
      <Link to={`/blog/${data.slug}`} className="font-bold text-brand-orange hover:underline">{data.title}</Link>
    </p>
  )
}

function Meta({ row }) {
  useDocumentMeta({
    title: row.name,
    description: metaDescription(row.headline || row.bio),
    path: `/spotlight/${row.slug}`,
    image: row.photo_url || undefined,
    type: 'article',
  })
  return null
}

function Profile() {
  const { slug } = useParams()
  const query = useSpotlightQuery(slug)
  const { theme } = usePageLook('spotlight')
  const row = query.data

  if (query.isError) return <div className="mx-auto max-w-[720px] px-5 py-12"><ErrorState message="Couldn't load this spotlight." onRetry={query.refetch} /></div>
  if (query.isLoading) return <div className="mx-auto max-w-[720px] px-5 py-12"><SkeletonText lines={8} /></div>
  if (!row) {
    return (
      <div className="mx-auto max-w-[720px] px-5 py-12">
        <EmptyState icon="groups" title="We could not find that spotlight" action={{ label: 'All spotlights', to: '/spotlight' }} />
      </div>
    )
  }

  const links = LINK_TYPES.filter((type) => row.links?.[type.key])

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-16 pt-8 sm:px-6">
      <Meta row={row} />
      <ContentLook theme={theme}>
        <ArticleHero
          back={{ to: '/spotlight', label: 'Back to Spotlight' }}
          eyebrow={[kindLabel(row.kind), row.level_or_year].filter(Boolean).join(' · ')}
          title={row.name}
          summary={row.headline}
          date={storyDate(row.published_at)}
        />
        <article className="mx-auto mt-8 max-w-[720px]">
          {row.photo_url && <img src={row.photo_url} alt={row.name} className="content-radius mx-auto max-h-[68vh] w-auto max-w-full" />}
          {row.bio && <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-ink">{row.bio}</p>}

          {row.achievements.length > 0 && (
            <section className="content-radius mt-8 bg-surface-low p-5">
              <h2 className="text-lg font-bold text-ink-900">Achievements</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
                {row.achievements.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          )}

          {row.story && <RichBody text={row.story} className="mt-8" />}

          {row.qa.map((item) => (
            <section key={item.q} className="mt-6">
              <h3 className="font-display text-xl font-bold text-ink-900">{item.q}</h3>
              <p className="mt-2 whitespace-pre-line text-lg leading-relaxed text-ink">{item.a}</p>
            </section>
          ))}

          {links.length > 0 && (
            <div className="mt-8 flex flex-wrap gap-4">
              {links.map((type) => (
                <a key={type.key} href={row.links[type.key]} target="_blank" rel="noopener noreferrer nofollow" className="text-sm font-bold text-brand-orange hover:underline">
                  {type.label}
                </a>
              ))}
            </div>
          )}

          {row.related_post_id && <RelatedPost id={row.related_post_id} />}

          <div className="mt-10"><ShareRow title={`${row.name}: ${row.headline}`} path={`/spotlight/${row.slug}`} /></div>
          <Engagement type="spotlight" id={row.id} />
          <div className="mt-6"><ReportProblem title={`Spotlight: ${row.name}`} /></div>
        </article>
      </ContentLook>
    </div>
  )
}

export default function SpotlightDetail() {
  return (
    <StoryGate flag="spotlight" title="Spotlight">
      <Profile />
    </StoryGate>
  )
}
