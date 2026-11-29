import { NavLink } from 'react-router-dom'

// The public HOD pages are one section, not five unrelated routes. A visitor who lands on Stats from a
// search result needs a way back to the fixtures without going through the hub, and `end` is what stops
// "Hub" staying highlighted on every sub-page.
const LINKS = [
  { to: '/hod-games', label: 'Hub', icon: 'home', end: true },
  { to: '/hod-games/stats', label: 'Stats', icon: 'insights' },
  { to: '/hod-games/teams', label: 'Teams', icon: 'groups' },
  { to: '/hod-games/players', label: 'Players', icon: 'person' },
  { to: '/hod-games/awards', label: 'Awards', icon: 'military_tech' },
  { to: '/hod-games/hall-of-fame', label: 'Hall of fame', icon: 'emoji_events' },
]

export default function HodNav({ className = '' }) {
  return (
    <nav
      aria-label="HOD Games sections"
      className={['flex flex-wrap gap-x-1 gap-y-1 rounded-lg border border-hairline bg-surface p-1', className].join(' ')}
    >
      {LINKS.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          className={({ isActive }) =>
            [
              'inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold no-underline',
              isActive ? 'bg-brand text-white' : 'text-ink-muted hover:bg-surface-low hover:text-ink-900',
            ].join(' ')
          }
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            {link.icon}
          </span>
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}
