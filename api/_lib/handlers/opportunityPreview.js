import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { renderPage, looksLikeBrowser, siteOrigin } from './og.js'
import { renderOpportunityCard, opportunityCardMeta, OG_WIDTH, OG_HEIGHT } from '../opportunityCardRender.js'
import { fetchImageBytes, readPublicLogo } from '../cardAssets.js'
import { opportunityPath } from '../opportunityDeadline.js'
// The shell reader is the same file read the news preview does; one copy means a deploy that
// forgets dist/index.html fails both previews the same way instead of one of them quietly.
import { readShell } from './newsPreview.js'

// Link previews for an opportunity listing. Same two-audience trick as newsPreview.js: one URL, meta
// tags for a crawler, the built app shell for a browser.
//
// Registered as `opportunity-preview` and `opportunity-image` on api/system.js rather than given
// their own entry points -- the Hobby plan's twelve function slots are all taken.
//
// Content types go on as a header, never through `res.type()`: Vercel's Node response has no
// `type()` method, and calling it fails the invocation instead of setting a header.
//
// Spec: docs/superpowers/specs/2026-12-11-opportunity-listings-design.md

function keyOf(req) {
  const raw = req.query?.key
  return typeof raw === 'string' ? raw.trim().slice(0, 300) : ''
}

async function findListing(client, id) {
  const { data } = await client
    .from('opportunities')
    .select('id, title, org, type, deadline, image_url')
    .eq('id', id)
    .maybeSingle()
  return data ?? null
}

async function isShareEnabled(client) {
  const { data: flag } = await client
    .from('feature_flags')
    .select('enabled')
    .eq('key', 'opportunities_share')
    .maybeSingle()
  // A missing row or a failed read means "not switched off", the same fail-open direction as the
  // news preview: a kill switch must not take every listing preview down because the read failed.
  return flag ? flag.enabled !== false : true
}

/**
 * Meta tags for a crawler, the app shell for a browser.
 *
 * Unknown id and flag off both hand a crawler the shell, so it reads the baseline tags index.html
 * already carries rather than a bespoke 404 card. The SPA decides whether the link is real.
 */
export function createOpportunityPreviewHandler({ getClient = getSupabaseAdmin, shell = readShell } = {}) {
  return async function handler(req, res) {
    const key = keyOf(req)
    const client = getClient()
    const enabled = await isShareEnabled(client)
    const listing = enabled && key ? await findListing(client, key) : null

    const html = shell()
    if (!html) {
      console.error('opportunity-preview: dist/index.html is missing from the function bundle')
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(looksLikeBrowser(req.headers) ? 500 : 404).send('Service unavailable')
      return
    }

    if (looksLikeBrowser(req.headers)) {
      // index.html carries hashed asset URLs, so a stale copy would point at files this deployment
      // has already deleted.
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.status(200).send(html)
      return
    }

    res.setHeader('Cache-Control', 'public, max-age=300')

    if (!listing) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.status(200).send(html)
      return
    }

    // The flyer is the preview image when there is one -- that is the picture the admin chose. The
    // generated card is the fallback, not the wrapper, so a shared flyer shows as itself.
    const image =
      listing.image_url ||
      `https://${siteOrigin()}/api/opportunity-image?key=${encodeURIComponent(listing.id)}`

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.status(200).send(
      renderPage({
        title: listing.title,
        description: opportunityCardMeta(listing),
        path: opportunityPath(listing.id),
        image,
        // Only the generated card has known dimensions; a flyer's are whatever the admin uploaded.
        imageWidth: listing.image_url ? undefined : OG_WIDTH,
        imageHeight: listing.image_url ? undefined : OG_HEIGHT,
      }),
    )
  }
}

/** The 1200x630 card, so the fallback preview can be cached independently of the tags. */
export function createOpportunityImageHandler({
  getClient = getSupabaseAdmin,
  fetchImage = fetchImageBytes,
  logo = readPublicLogo,
} = {}) {
  return async function handler(req, res) {
    const key = keyOf(req)
    const client = getClient()
    if (!(await isShareEnabled(client))) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(404).send('Not found')
      return
    }
    const listing = key ? await findListing(client, key) : null
    if (!listing) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.status(404).send('Not found')
      return
    }

    const imageBuffer = listing.image_url ? await fetchImage(listing.image_url) : null
    const png = await renderOpportunityCard({
      title: listing.title,
      org: listing.org,
      type: listing.type,
      deadline: listing.deadline,
      imageBuffer,
      logoBuffer: logo(),
    })

    res.setHeader('Cache-Control', 'public, s-maxage=86400')
    res.setHeader('Content-Type', 'image/png')
    res.status(200).send(png)
  }
}
