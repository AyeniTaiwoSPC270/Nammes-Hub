import { SOCIAL_PLATFORMS } from '../SocialIcons'
import { LINK_TYPES } from '../../../api/_lib/storyRules.js'

const address = (url) => url.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, '')

/** A person's own links, drawn as buttons with the address showing: a lone coloured word did not read as a link. */
export default function ProfileLinks({ links }) {
  const shown = LINK_TYPES.filter((type) => links?.[type.key])
  if (shown.length === 0) return null

  return (
    <ul className="mt-8 flex flex-col gap-3">
      {shown.map((type) => {
        const Icon = SOCIAL_PLATFORMS.find((platform) => platform.key === `${type.key}_url`)?.Icon
        return (
          <li key={type.key}>
            <a
              href={links[type.key]}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="flex items-center gap-3 rounded-lg border border-hairline bg-surface p-4 no-underline transition-colors hover:border-brand-orange"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-900 text-white" aria-hidden="true">
                {Icon ? <Icon className="size-5" /> : <span className="material-symbols-outlined text-xl">link</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink-900">{type.label}</span>
                <span className="block truncate text-sm text-ink-muted">{address(links[type.key])}</span>
              </span>
              <span className="material-symbols-outlined text-brand-orange" aria-hidden="true">arrow_forward</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
