import { SPOTLIGHT_KINDS } from '../../../api/_lib/storyRules.js'

export const kindLabel = (value) => SPOTLIGHT_KINDS.find((kind) => kind.value === value)?.label ?? 'Spotlight'

export function storyDate(value) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}

const HONORIFIC = /^(?:dr|prof|engr|mr|mrs|ms|miss)\.?$/i

/**
 * The big line over a profile: the admin's own title if they wrote one. Otherwise a student or alumnus is greeted by first name; a team or a member of staff
 * keeps their full name, where "It's all about Dr!" or a team's first word would read as a mistake.
 */
export function spotlightHeadline({ kind, name, page_title: own }) {
  if (own?.trim()) return own.trim()
  if (kind !== 'student' && kind !== 'alumni') return name
  const first = String(name).trim().split(/\s+/).find((word) => !HONORIFIC.test(word))
  return first ? `It’s all about ${first}!` : name
}
