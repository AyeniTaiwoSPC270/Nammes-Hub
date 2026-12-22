import HomeStories from './HomeStories'
import { StoryCard } from '../content/ContentCards'
import { storyDate } from './storyFormat'
import { usePublishedPostsQuery } from '../../data/blog'
import { useStoryFlag } from '../../data/storyFlags'
import { usePageLook } from '../../data/contentLooks'
import { defaultTheme } from '../../../api/_lib/contentTheme.js'

/** The newest posts on Home. Nothing at all while the switch is off or nothing has been published. */
export default function BlogHomeBlock() {
  const { enabled } = useStoryFlag('blog')
  const { data } = usePublishedPostsQuery({ enabled })
  const look = usePageLook('blog')
  if (!enabled || !data?.length) return null
  const theme = look.onHome ? look.theme : defaultTheme('blog')

  return (
    <HomeStories title="From the blog" to="/blog" action="Read all" theme={theme}>
      {data.slice(0, 3).map((row) => (
        <StoryCard
          key={row.id}
          to={`/blog/${row.slug}`}
          theme={theme}
          image={row.cover_url}
          eyebrow={row.tags[0]}
          title={row.title}
          excerpt={row.summary}
          meta={[row.author_name, storyDate(row.published_at)].filter(Boolean).join(' · ')}
        />
      ))}
    </HomeStories>
  )
}
