import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { renderPage, siteOrigin } from './og.js'
import { readShell } from './newsPreview.js'
import { OG_WIDTH, OG_HEIGHT } from '../newsCardRender.js'
import { renderStoryCard } from '../storyCardRender.js'
import { fetchImageBytes, readHubMark } from '../cardAssets.js'
import { isShareBot } from '../shareBots.js'
import { readingMinutes, richTextPlain } from '../../../src/lib/richText.js'
import { kindLabel, spotlightHeadline } from '../../../src/components/stories/storyFormat.js'

// Link previews for one spotlight or blog post, the same two-audience trick as newsPreview.js. Only a
// published row is ever read, and only while its feature is switched on: the service role sees drafts.

export const STORY_TYPES = {
  spotlight: {
    table: 'spotlights',
    flag: 'spotlight',
    columns: 'slug, name, kind, headline, page_title, bio, photo_url',
    card: (row) => ({ kind: kindLabel(row.kind), title: spotlightHeadline(row), summary: row.headline }),
    view: (row) => ({ title: row.name, description: row.headline || row.bio, image: row.photo_url }),
  },
  blog: {
    table: 'blog_posts',
    flag: 'blog',
    columns: 'slug, title, summary, body, cover_url, tags',
    card: (row) => ({ tag: row.tags?.[0], minutes: readingMinutes(row.body), title: row.title, summary: row.summary }),
    view: (row) => ({ title: row.title, description: row.summary || richTextPlain(row.body), image: row.cover_url }),
  },
}

const clip = (text, max = 160) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`)

async function findStory(client, req) {
  const type = Object.hasOwn(STORY_TYPES, req.query?.type) ? STORY_TYPES[req.query.type] : null
  const slug = typeof req.query?.slug === 'string' ? req.query.slug.slice(0, 120) : ''
  if (!type || !slug) return { type: null, row: null }
  const { data: flag } = await client.from('feature_flags').select('enabled').eq('key', type.flag).maybeSingle()
  if (flag?.enabled !== true) return { type, row: null }
  const { data } = await client.from(type.table).select(type.columns).eq('slug', slug).eq('status', 'published').maybeSingle()
  return { type, row: data ?? null }
}

export function createStoryPreviewHandler({ getClient = getSupabaseAdmin, shell = readShell } = {}) {
  return async function handler(req, res) {
    const { type, row } = isShareBot(req.headers) ? await findStory(getClient(), req) : { type: null, row: null }
    if (!row) {
      const html = shell()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
      if (!html) {
        console.error('story-preview: dist/index.html is missing from the function bundle')
        res.status(500).send('Service unavailable')
        return
      }
      res.status(200).send(html)
      return
    }
    const view = type.view(row)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.status(200).send(
      renderPage({
        title: view.title,
        description: clip(view.description ?? ''),
        path: `/${req.query.type}/${row.slug}`,
        image: `https://${siteOrigin()}/api/story-image?type=${req.query.type}&slug=${encodeURIComponent(row.slug)}`,
        imageWidth: OG_WIDTH,
        imageHeight: OG_HEIGHT,
      }),
    )
  }
}

export function createStoryImageHandler({ getClient = getSupabaseAdmin, fetchImage = fetchImageBytes, logo = readHubMark } = {}) {
  return async function handler(req, res) {
    const { type, row } = await findStory(getClient(), req)
    if (!row) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(404).send('Not found')
      return
    }
    const view = type.view(row)
    const imageBuffer = view.image ? await fetchImage(view.image) : null
    const png = await renderStoryCard(req.query.type, { ...type.card(row), imageBuffer, markBuffer: logo() })
    res.setHeader('Cache-Control', 'public, s-maxage=86400')
    res.setHeader('Content-Type', 'image/png')
    res.status(200).send(png)
  }
}
