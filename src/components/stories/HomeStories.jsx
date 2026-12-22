import { useNavigate } from 'react-router-dom'
import Button from '../ui/Button'
import Reveal from '../ui/Reveal'
import { ContentFeed } from '../content/ContentCards'

/** The shell both story blocks on Home share: a heading, a way to the full list, and a row of cards. */
export default function HomeStories({ title, to, action, theme, children }) {
  const navigate = useNavigate()
  return (
    <Reveal as="section" className="w-full py-10 sm:py-16">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-bold text-ink-900 sm:text-3xl">{title}</h2>
          <Button variant="ghost" size="sm" onClick={() => navigate(to)}>{action}</Button>
        </div>
        <ContentFeed theme={theme} className="content-swipe">{children}</ContentFeed>
      </div>
    </Reveal>
  )
}
