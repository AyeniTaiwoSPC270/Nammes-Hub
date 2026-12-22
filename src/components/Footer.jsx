import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import SocialIcons from './SocialIcons'
import FeedbackLauncher from './FeedbackLauncher'
import { useSiteContentQuery } from '../data/siteContent'
import { useCalendarFlag } from '../data/calendar'
import { useHodFlag } from '../data/hod'
import { useMerchFlag } from '../data/merch'
import { useStoryFlag } from '../data/storyFlags'
import { HANDBOOK_DOWNLOAD_NAME, useHandbookPdfUrl } from '../data/handbook'

const linkGroups = [
  {
    heading: 'Explore',
    items: [
      { label: 'Home', to: '/' },
      { label: 'Outlines', to: '/outlines' },
      { label: 'Events', to: '/events' },
      // Hidden with the rest of the feature when the calendar kill switch is off, so a footer link is
      // never the one dead end left on the site.
      { label: 'Calendar', to: '/calendar', requires: 'calendar' },
      { label: 'HOD Games', to: '/hod-games', requires: 'hod_games' },
      { label: 'Merch', to: '/merch', requires: 'merch' },
      { label: 'Quizzes & battles', to: '/quiz' },
      { label: 'CBT practice', to: '/cbt' },
      { label: 'Meet the Excos', to: '/excos' },
    ],
  },
  {
    heading: 'Resources',
    items: [
      { label: 'Resources', to: '/resources' },
      { label: 'News', to: '/news' },
      { label: 'Spotlight', to: '/spotlight', requires: 'spotlight' },
      { label: 'Blog', to: '/blog', requires: 'blog' },
      { label: 'Opportunities', to: '/opportunities' },
      { label: 'User handbook (PDF)', handbook: true },
    ],
  },
  {
    heading: 'Department',
    items: [
      { label: 'CGPA calculator', to: '/cgpa' },
      // The page the printed follow QR opens, so the same destination is reachable without a poster.
      { label: 'Follow us', to: '/follow' },
      { label: 'Contact Us', to: '/contact' },
      { label: 'Privacy', to: '/privacy' },
      { label: 'Sign in', to: '/login' },
      // Not a route: it opens the rating modal in place, and disappears with the rest of the
      // feature when the feedback switch is off.
      { label: 'Rate the Hub', feedback: true },
    ],
  },
]

export default function Footer() {
  const year = new Date().getFullYear()
  const contentQuery = useSiteContentQuery()
  const substackUrl = contentQuery.data?.substack_url
  const handbookUrl = useHandbookPdfUrl()
  const calendarEnabled = useCalendarFlag()
  const hodEnabled = useHodFlag()
  const merchEnabled = useMerchFlag()
  const spotlightEnabled = useStoryFlag('spotlight').enabled
  const blogEnabled = useStoryFlag('blog').enabled
  const flags = useMemo(
    () => ({ calendar: calendarEnabled, hod_games: hodEnabled, merch: merchEnabled, spotlight: spotlightEnabled, blog: blogEnabled }),
    [calendarEnabled, hodEnabled, merchEnabled, spotlightEnabled, blogEnabled],
  )

  const groups = useMemo(
    () =>
      linkGroups.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.requires || flags[item.requires] !== false),
      })),
    [flags],
  )

  return (
    <footer className="mt-auto bg-green-900 text-white/72">
      <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-4 border-b border-white/10 px-8 py-5">
        <span className="text-sm text-white/80">Have a question for the association?</span>
        <Link
          to="/excos"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange-500 no-underline hover:text-orange-100"
        >
          Reach an Exco
          <span className="material-symbols-outlined text-base">arrow_forward</span>
        </Link>
      </div>

      <div className="mx-auto max-w-[1080px] px-8 pt-10">
        <h3 className="text-xl font-bold text-white">Stay Connected With Us</h3>
        <p className="mt-1 text-sm font-semibold text-white/90">Subscribe to our Newsletter</p>
        <p className="mt-1 max-w-md text-sm text-white/70">
          Get the latest updates, events, and opportunities delivered to your inbox.
        </p>
        {substackUrl && (
          <iframe
            src={`${substackUrl.replace(/\/+$/, '')}/embed`}
            width="480"
            height="320"
            style={{ border: '1px solid #EEE', background: 'white' }}
            frameBorder="0"
            scrolling="no"
            title="Subscribe to the NAMMES Communique newsletter"
            loading="lazy"
            className="mt-4 max-w-full rounded-lg"
          />
        )}
      </div>

      <div className="mx-auto flex max-w-[1080px] flex-wrap justify-between gap-10 px-8 pt-10 pb-8">
        <div className="max-w-88 min-w-56 flex-[2]">
          <span className="inline-flex items-center gap-2 whitespace-nowrap font-display text-2xl font-bold text-white">
            <img src="/logo-small.png" alt="" width="36" height="36" loading="lazy" decoding="async" className="h-9 w-9" />
            NAMMES HUB
          </span>
          <span className="mt-2 block h-0.5 w-10 rounded-full bg-orange-500" />
          <p className="mt-4 text-sm leading-relaxed">
            National Association of Metallurgical and Material Engineering Students, University of Lagos Chapter
          </p>
          <SocialIcons className="mt-5" />
        </div>

        <div className="flex flex-1 flex-wrap justify-between gap-8">
          {groups.map((group) => (
            <div key={group.heading}>
              <div className="mb-3 text-xs font-semibold uppercase tracking-[.05em] text-orange-500">
                {group.heading}
              </div>
              <div className="flex flex-col gap-2">
                {group.items.map((item) =>
                  item.handbook ? (
                    <a key={item.label} href={handbookUrl} download={HANDBOOK_DOWNLOAD_NAME} className="text-sm text-white/80 no-underline hover:text-white hover:underline">
                      {item.label}
                    </a>
                  ) : item.feedback ? (
                    <FeedbackLauncher
                      key={item.label}
                      className="text-sm text-white/80 no-underline hover:text-white hover:underline"
                    >
                      {item.label}
                    </FeedbackLauncher>
                  ) : (
                    <Link key={item.label} to={item.to} className="text-sm text-white/80 no-underline hover:text-white hover:underline">
                      {item.label}
                    </Link>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto flex max-w-[1080px] flex-wrap justify-between gap-2 border-t border-white/10 px-8 py-5 text-xs text-white/50">
        <span>&copy; {year} NAMMES HUB. All rights reserved.</span>
        <span>University of Lagos, Faculty of Engineering</span>
      </div>

      {/* The one automatic entry point, mounted here because the footer is on every page. It
          renders nothing unless the switch is on and this device has not been asked before. */}
      <FeedbackLauncher auto />
    </footer>
  )
}
