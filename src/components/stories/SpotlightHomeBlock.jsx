import HomeStories from './HomeStories'
import { StoryCard } from '../content/ContentCards'
import { kindLabel } from './storyFormat'
import { usePublishedSpotlightsQuery } from '../../data/spotlights'
import { useStoryFlag } from '../../data/storyFlags'
import { usePageLook } from '../../data/contentLooks'
import { defaultTheme } from '../../../api/_lib/contentTheme.js'

/** The newest spotlights on Home. Nothing at all while the switch is off or nobody has been featured. */
export default function SpotlightHomeBlock() {
  const { enabled } = useStoryFlag('spotlight')
  const { data } = usePublishedSpotlightsQuery({ limit: 3, enabled })
  const look = usePageLook('spotlight')
  if (!enabled || !data?.length) return null
  const theme = look.onHome ? look.theme : defaultTheme('spotlight')

  return (
    <HomeStories title="Spotlight" to="/spotlight" action="See everyone" theme={theme}>
      {data.map((row) => (
        <StoryCard
          key={row.id}
          to={`/spotlight/${row.slug}`}
          theme={theme}
          image={row.photo_url}
          eyebrow={[kindLabel(row.kind), row.level_or_year].filter(Boolean).join(' · ')}
          title={row.name}
          excerpt={row.headline}
        />
      ))}
    </HomeStories>
  )
}
