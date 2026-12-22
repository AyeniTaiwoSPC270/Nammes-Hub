import { lazy } from 'react'
import StoryAdminShell from '../components/StoryAdminShell'
import { SPOTLIGHT_TABS } from '../lib/adminStoryTabs'
import AdminSpotlightProfiles from './AdminSpotlightProfiles'

const Suggestions = lazy(() => import('./AdminSpotlightSuggestions'))
const Design = lazy(() => import('./ContentDesign').then((m) => ({ default: m.ContentDesignBody })))

export default function AdminSpotlight() {
  return (
    <StoryAdminShell
      title="Spotlight"
      tabs={SPOTLIGHT_TABS}
      render={(tab) => {
        if (tab === 'suggestions') return <Suggestions />
        if (tab === 'design') return <Design page="spotlight" />
        return <AdminSpotlightProfiles />
      }}
    />
  )
}
