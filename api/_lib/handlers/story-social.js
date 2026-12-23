import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { bearerToken, getCaller } from '../authz.js'
import { fetchImageBytes, readHubMark } from '../cardAssets.js'
import { renderStorySocial } from '../storyCardRender.js'
import { STORY_TYPES } from './storyPreview.js'
import { extractPullQuote } from '../../../src/lib/richText.js'

// The tall picture an admin posts on social media. Unlike story-image it draws a draft too, because the post is
// prepared before the story goes live, so it needs an admin's session and is never cached.
const EXTRA_COLUMNS = { spotlight: ', story', blog: '' }

export function createStorySocialHandler({ getClient = getSupabaseAdmin, fetchImage = fetchImageBytes, logo = readHubMark } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }
    const client = getClient()
    const caller = await getCaller(client, bearerToken(req))
    if (caller.error) {
      const [status, message] = caller.error
      res.status(status).json({ error: message })
      return
    }
    if (!caller.isAdmin) {
      res.status(403).json({ error: 'Admins only' })
      return
    }

    const name = req.body?.type
    const type = typeof name === 'string' && Object.hasOwn(STORY_TYPES, name) ? STORY_TYPES[name] : null
    const id = typeof req.body?.id === 'string' ? req.body.id : ''
    if (!type || !id) {
      res.status(400).json({ error: 'Choose a story first.' })
      return
    }
    const { data: row, error } = await client.from(type.table).select(type.columns + EXTRA_COLUMNS[name]).eq('id', id).maybeSingle()
    if (error || !row) {
      if (error) console.error('story-social: could not read the story', error)
      res.status(error ? 500 : 404).json({ error: error ? 'Could not read that story. Try again.' : 'That story no longer exists.' })
      return
    }

    const { image } = type.view(row)
    const imageBuffer = image ? await fetchImage(image, 8000) : null
    // A link preview quietly does without its photo; somebody about to post this one needs to be told.
    if (image && !imageBuffer) {
      res.status(502).json({ error: 'The photo did not load. Try again.' })
      return
    }
    const spot = name === 'spotlight'
    const jpeg = await renderStorySocial(name, {
      ...type.card(row),
      ...(spot && { name: row.name, quote: extractPullQuote(row.story).quote }),
      imageBuffer,
      markBuffer: logo({ white: !spot }),
    })
    res.setHeader('Content-Type', 'image/jpeg')
    res.status(200).send(jpeg)
  }
}
