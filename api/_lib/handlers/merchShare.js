import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { formatNaira } from '../merchRules.js'
import { renderPage, looksLikeBrowser, siteOrigin } from './og.js'
import { renderMerchCard, OG_WIDTH, OG_HEIGHT } from '../merchCardRender.js'
import { fetchImageBytes, readPublicLogo } from '../cardAssets.js'

// The link a merch card is shared as.
//
// `/m/<id>` is the address a student pastes into WhatsApp; this handler serves it twice, because a
// chat app and a person want different things from the same URL. WhatsApp, Telegram and X do not
// run JavaScript and do not follow a redirect when they want a preview, so they get meta tags with
// an image. A browser is sent on to the item page. That is exactly the split og.js makes for quiz
// links, and `looksLikeBrowser` is reused rather than re-guessed.
//
// Why a separate card endpoint instead of a stored image: the card has to name the item and its
// price, and both are admin-editable. A generated PNG is always right; an uploaded one is right
// until the next price change.
//
// Both actions are registered on api/system.js, not given entry points of their own -- the same
// twelve-function budget the rest of the merch actions live inside.
//
// Public on purpose: an item page is public while the item is live (the store's flag gates the
// page), so a preview naming it discloses nothing a visitor cannot already see. Nothing private is
// read and every rendered value is escaped by renderPage.

// `merch-images` is a public bucket (see the merch migration's storage policies), so the card can
// fetch the photo without a signed URL. The name is repeated from src/data/merch.js because that
// module imports the browser Supabase client; the bucket id is in the migration either way.
const IMAGE_BUCKET = 'merch-images'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const GENERIC = {
  title: 'NAMMES Hub merch',
  description: 'Official NAMMES Hub merch. See what is on sale and how to get it.',
  path: '/merch',
}

function idOf(req) {
  const raw = req.query?.id
  return typeof raw === 'string' ? raw.trim().slice(0, 64) : ''
}

function photoUrl(client, storedPath) {
  if (typeof storedPath !== 'string' || !storedPath) return null
  if (/^https?:\/\//i.test(storedPath)) return storedPath
  return client.storage.from(IMAGE_BUCKET).getPublicUrl(storedPath).data?.publicUrl ?? null
}

/** A missing flag row means the store was never opened, which is off — unlike a failed read of a row. */
async function merchIsOn(client) {
  const { data } = await client.from('feature_flags').select('enabled').eq('key', 'merch').maybeSingle()
  return data?.enabled === true
}

/** Only a live item has a shareable page; a closed or draft one must not keep advertising itself. */
async function findLiveItem(client, id) {
  if (!UUID.test(id)) return null
  const { data } = await client
    .from('merch_items')
    .select('id, name, price_ngn, image_paths, status')
    .eq('id', id)
    .maybeSingle()
  return data && data.status === 'live' ? data : null
}

export function createMerchShareHandler({ getClient = getSupabaseAdmin } = {}) {
  return async function handler(req, res) {
    const id = idOf(req)

    // A person tapping the link wants the item, not a page about it. No-store, because a cached
    // redirect would follow a later share of the same id to a stale decision.
    if (looksLikeBrowser(req.headers)) {
      res.setHeader('Cache-Control', 'no-store')
      res.redirect(302, UUID.test(id) ? `/merch/${id}` : '/merch')
      return
    }

    const client = getClient()
    const item = (await merchIsOn(client)) && id ? await findLiveItem(client, id) : null

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    // WhatsApp refetches aggressively; without this every share cold-starts a handler.
    res.setHeader('Cache-Control', 'public, max-age=300')

    if (!item) {
      res.status(200).send(renderPage(GENERIC))
      return
    }

    res.status(200).send(
      renderPage({
        title: item.name,
        description: `${formatNaira(item.price_ngn)} — official NAMMES Hub merch. Open the link to order.`,
        path: `/merch/${item.id}`,
        image: `https://${siteOrigin()}/api/merch-share-card?id=${encodeURIComponent(item.id)}`,
        imageWidth: OG_WIDTH,
        imageHeight: OG_HEIGHT,
      }),
    )
  }
}

/** The 1200x630 card, served separately so a crawler can cache the picture without the tags. */
export function createMerchCardHandler({
  getClient = getSupabaseAdmin,
  fetchImage = fetchImageBytes,
  logo = readPublicLogo,
  render = renderMerchCard,
} = {}) {
  return async function handler(req, res) {
    const client = getClient()
    const item = (await merchIsOn(client)) && idOf(req) ? await findLiveItem(client, idOf(req)) : null

    if (!item) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(404).send('Not found')
      return
    }

    const stored = Array.isArray(item.image_paths) ? item.image_paths[0] : null
    const imageBuffer = stored ? await fetchImage(photoUrl(client, stored)) : null
    const png = await render({
      name: item.name,
      price: formatNaira(item.price_ngn),
      imageBuffer,
      logoBuffer: logo(),
    })

    // The card is derived from a row that changes rarely, and WhatsApp re-fetches aggressively;
    // caching is what stops every preview cold-starting the canvas renderer.
    res.setHeader('Cache-Control', 'public, s-maxage=86400')
    res.setHeader('Content-Type', 'image/png')
    res.status(200).send(png)
  }
}

export default createMerchShareHandler()
