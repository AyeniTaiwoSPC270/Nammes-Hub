import { lazy } from 'react'
import StoryAdminShell from '../components/StoryAdminShell'
import { BLOG_TABS } from '../lib/adminStoryTabs'
import AdminBlogPosts from './AdminBlogPosts'

const Writers = lazy(() => import('./AdminBlogWriters'))
const Design = lazy(() => import('./ContentDesign').then((m) => ({ default: m.ContentDesignBody })))

export default function AdminBlog() {
  return (
    <StoryAdminShell
      title="Blog"
      tabs={BLOG_TABS}
      render={(tab) => {
        if (tab === 'writers') return <Writers />
        if (tab === 'design') return <Design page="blog" />
        return <AdminBlogPosts />
      }}
    />
  )
}
