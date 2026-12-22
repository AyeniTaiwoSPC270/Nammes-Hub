import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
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
import { kindLabel, spotlightHeadline, storyDate } from '../../../components/stories/storyFormat'
import { useSpotlightQuery } from '../../../data/spotlights'
import { usePageLook } from '../../../data/contentLooks'
import { supabase } from '../../../lib/supabaseClient'
import { extractPullQuote } from '../../../lib/richText'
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
  const { quote, rest } = extractPullQuote(row.story)
  const hasMain = Boolean(rest.trim() || row.qa.length || links.length || row.related_post_id)
  const hasAside = Boolean(quote || row.achievements.length)

  return (
    <ContentLook theme={theme} className="relative pb-16 pt-8">
      <Meta row={row} />
      <span aria-hidden="true" className="absolute left-0 top-0 h-56 w-2 bg-orange-500 sm:w-6" />
      <div className="mx-auto max-w-[1120px] px-5 sm:px-10">
        <Link to="/spotlight" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900 transition-colors hover:text-brand">
          <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>
          Back to Spotlight
        </Link>

        <div className="mt-6 grid gap-10 lg:grid-cols-2 lg:gap-14">
          <Reveal>
            <header>
              <p className="text-xs font-bold uppercase tracking-[.05em] text-orange-600 dark:text-orange-500">Spotlight · {kindLabel(row.kind)}</p>
              <h1 className="mt-4 break-words text-5xl font-bold leading-[1.1] text-ink-900 lg:text-7xl">{spotlightHeadline(row)}</h1>
              {row.headline && <p className="mt-6 text-xl leading-relaxed text-ink-muted">{row.headline}</p>}
              {row.bio && <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-ink">{row.bio}</p>}
            </header>
          </Reveal>

          <figure className="relative self-start">
            <div aria-hidden="true" className="absolute inset-y-0 left-8 right-0 rounded-lg bg-green-900 dark:bg-surface-low lg:left-16" />
            <div className="relative pt-7 lg:pt-14">
              {row.photo_url && (
                <div className="mr-6 overflow-hidden rounded-lg lg:mr-10">
                  <ImageReveal src={row.photo_url} alt={row.name} className="aspect-[4/5] w-full object-cover object-top" />
                </div>
              )}
              <figcaption className="ml-8 p-6 text-right text-white lg:ml-16">
                <span className="block break-words text-2xl font-bold sm:text-3xl">{row.name}</span>
                {row.level_or_year && <span className="mt-1 block text-xs font-semibold uppercase tracking-[.05em]">{row.level_or_year}</span>}
                <span className="mt-1 block text-xs text-white/70">{storyDate(row.published_at)}</span>
              </figcaption>
            </div>
          </figure>
        </div>

        {(hasMain || hasAside) && (
          <div className={`mt-12 grid gap-10 lg:gap-14 ${hasMain && hasAside ? 'lg:grid-cols-[1fr_330px]' : ''}`}>
            {hasMain && (
              <Reveal className="min-w-0">
                <article className="min-w-0">
                  {rest.trim() && <RichBody text={rest} />}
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
                </article>
              </Reveal>
            )}
            {hasAside && (
              <Reveal delay={0.12}>
                <aside className="flex flex-col gap-8">
                  {quote && (
                    <blockquote className="relative mt-10 rounded-lg bg-orange-500 px-7 pb-7 pt-8 text-xl font-bold leading-relaxed text-white">
                      <span aria-hidden="true" className="absolute -top-11 left-4 text-[8rem] font-bold leading-none text-brand">“</span>
                      {quote}
                    </blockquote>
                  )}
                  {row.achievements.length > 0 && (
                    <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
                      <h2 className="text-xs font-bold uppercase tracking-[.05em] text-orange-600 dark:text-orange-500">Achievements</h2>
                      <ul className="mt-2 divide-y divide-hairline text-sm font-semibold text-ink">
                        {row.achievements.map((item) => <li key={item} className="py-2.5">{item}</li>)}
                      </ul>
                    </section>
                  )}
                </aside>
              </Reveal>
            )}
          </div>
        )}

        <Reveal>
          <div className="mt-10 border-t border-hairline pt-6">
            <ShareRow title={`${row.name}: ${row.headline}`} path={`/spotlight/${row.slug}`} />
            <Engagement type="spotlight" id={row.id} />
            <div className="mt-6"><ReportProblem title={`Spotlight: ${row.name}`} /></div>
          </div>
        </Reveal>
      </div>
    </ContentLook>
  )
}

export default function SpotlightDetail() {
  return (
    <StoryGate flag="spotlight" title="Spotlight">
      <Profile />
    </StoryGate>
  )
}
