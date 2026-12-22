import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { renderPage, siteOrigin } from './og.js'
import { readShell } from './pagePreview.js'
import { renderNewsCard, OG_WIDTH, OG_HEIGHT } from '../newsCardRender.js'
import { fetchImageBytes, readHubMark } from '../cardAssets.js'
import { isShareBot } from '../shareBots.js'
import { ogCardPath } from '../ogPages.js'
import { richTextPlain } from '../../../src/lib/richText.js'

// Link previews for a single event or form: its own title, over its own picture when it has one.
//
// `vercel.json` sends only crawlers here, like the section previews. Both tables are already readable by anyone
// (`events_public_select`, `forms_select_all`), so naming a row in a preview discloses nothing.

const TYPES = {
  events: {
    table: 'events',
    columns: 'id, title, description, image_url',
    eyebrow: 'EVENT',
    fallback: 'An event from NAMMES, University of Lagos.',
    picture: (row) => row.image_url,
  },
  forms: {
    table: 'forms',
    columns: 'id, title, description, theme',
    eyebrow: 'FORM',
    fallback: 'Open the link to fill in this form.',
    picture: (row) => row.theme?.header?.url,
  },
}

function read(req) {
  const { type, id } = req.query ?? {}
  const config = typeof type === 'string' && Object.hasOwn(TYPES, type) ? TYPES[type] : null
  return { type, config, id: typeof id === 'string' ? id.trim().slice(0, 200) : '' }
}

async function findRow(client, config, id) {
  if (!config || !id) return null
  // A malformed form id is a query error rather than an empty result; either way there is no row.
  const { data } = await client.from(config.table).select(config.columns).eq('id', id).maybeSingle()
  return data ?? null
}

function excerpt(text, fallback) {
  const plain = richTextPlain(text ?? '')
  if (!plain) return fallback
  return plain.length <= 160 ? plain : `${plain.slice(0, 159).trimEnd()}…`
}

export function createItemPreviewHandler({ getClient = getSupabaseAdmin, shell = readShell } = {}) {
  return async function handler(req, res) {
    const { type, config, id } = read(req)
    const row = isShareBot(req.headers) ? await findRow(getClient(), config, id) : null

    // A person, or a link to nothing: the app shell, which decides what to show.
    if (!row) {
      const html = shell()
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
      if (!html) {
        res.status(404).send('Not found')
        return
      }
      res.status(200).send(html)
      return
    }

    res.setHeader('Cache-Control', 'public, max-age=300')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.status(200).send(
      renderPage({
        title: row.title,
        description: excerpt(row.description, config.fallback),
        path: `/${type}/${encodeURIComponent(row.id)}`,
        image: `https://${siteOrigin()}/api/system?action=item-image&type=${type}&id=${encodeURIComponent(row.id)}`,
        imageWidth: OG_WIDTH,
        imageHeight: OG_HEIGHT,
      }),
    )
  }
}

export function createItemImageHandler({
  getClient = getSupabaseAdmin,
  fetchImage = fetchImageBytes,
  logo = readHubMark,
} = {}) {
  return async function handler(req, res) {
    const { type, config, id } = read(req)
    const row = await findRow(getClient(), config, id)
    if (!row) {
      // The section's own card, so a deleted row still previews as something.
      res.redirect(302, ogCardPath(config ? type : 'home'))
      return
    }

    const picture = config.picture(row)
    const png = await renderNewsCard({
      title: row.title,
      eyebrow: config.eyebrow,
      imageBuffer: picture ? await fetchImage(picture) : null,
      logoBuffer: logo(),
    })
    res.setHeader('Cache-Control', 'public, s-maxage=86400')
    res.setHeader('Content-Type', 'image/png')
    res.status(200).send(png)
  }
}
