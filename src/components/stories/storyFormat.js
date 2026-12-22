import { SPOTLIGHT_KINDS } from '../../../api/_lib/storyRules.js'

export const kindLabel = (value) => SPOTLIGHT_KINDS.find((kind) => kind.value === value)?.label ?? 'Spotlight'

export function storyDate(value) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
}
