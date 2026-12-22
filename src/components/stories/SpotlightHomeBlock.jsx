import { useNavigate } from 'react-router-dom'
import Button from '../ui/Button'
import Reveal from '../ui/Reveal'
import { ContentFeed, StoryCard } from '../content/ContentCards'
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
  const navigate = useNavigate()
  if (!enabled || !data?.length) return null
  const theme = look.onHome ? look.theme : defaultTheme('spotlight')

  return (
    <Reveal as="section" className="w-full py-16">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold text-ink-900 sm:text-3xl">Spotlight</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate('/spotlight')}>See everyone</Button>
        </div>
        <ContentFeed theme={theme}>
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
        </ContentFeed>
      </div>
    </Reveal>
  )
}
