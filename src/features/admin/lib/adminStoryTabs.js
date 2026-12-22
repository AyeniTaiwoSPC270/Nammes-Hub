// The tab lists for Admin -> Spotlight and Admin -> Blog, as data so a stale ?tab= lands on a working screen.
export const SPOTLIGHT_TABS = [
  { id: 'profiles', label: 'Profiles', description: 'Write, publish and archive spotlights.' },
  { id: 'suggestions', label: 'Suggestions', description: 'Nominations and self-submissions sent by members.' },
  { id: 'design', label: 'Design', description: 'How the Spotlight pages look.' },
]

export const BLOG_TABS = [
  { id: 'posts', label: 'Posts', description: 'Write posts and approve what invited writers send in.' },
  { id: 'writers', label: 'Writers', description: 'Who may draft posts.' },
  { id: 'design', label: 'Design', description: 'How the Blog pages look.' },
]

export const normalizeStoryTab = (tabs, value) => (tabs.some((tab) => tab.id === value) ? value : tabs[0].id)
